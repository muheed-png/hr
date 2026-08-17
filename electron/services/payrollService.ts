/**
 * AMC HR — Payroll Service (sql.js version)
 * Compliant with UAE Federal Decree-Law No. 33 of 2021 and Central Bank WPS SIF standard.
 */

import { v4 as uuidv4 } from 'uuid'
import crypto from 'crypto'
import { dbRun, dbGet, dbAll } from '../db/connection'
import { getMonthlyAttendanceSummary } from './attendanceService'
import {
  calculateOvertimeAmount, calculateSickLeaveDeduction,
  getDailyRate, round2
} from '../utils/uaeLaw'
import dayjs from 'dayjs'
import path from 'path'
import { app, shell } from 'electron'
import fs from 'fs'

export interface PayrollPreviewEntry {
  employeeId: string
  employeeCode: string
  fullName: string
  designation: string
  basicSalary: number
  housingAllowance: number
  transportAllowance: number
  otherAllowances: number
  grossSalary: number
  workingDays: number
  presentDays: number
  absentDays: number
  annualLeaveDays: number
  sickLeave100Days: number
  sickLeave50Days: number
  sickLeaveUnpaidDays: number
  normalOtHours: number
  holidayOtHours: number
  fridayOtHours: number
  normalOtAmount: number
  holidayOtAmount: number
  absentDeduction: number
  sickLeaveDeduction: number
  lateDeduction: number
  manualAdditions: number
  manualAdditionsNote: string
  manualDeductions: number
  manualDeductionsNote: string
  totalEarnings: number
  totalDeductions: number
  netSalary: number
  iban: string
  wpsPersonId: string
  payslipHash: string
}

interface DbEmp {
  id: string
  employee_code: string
  full_name: string
  designation: string
  bank_iban: string | null
  wps_person_id: string | null
}

interface DbSal {
  basic_salary: number
  housing_allowance: number
  transport_allowance: number
  food_allowance: number
  telephone_allowance: number
  other_allowance: number
  gross_salary: number
}

interface DbLeaveReq {
  employee_id: string
  leave_type: string
  total_days: number
}

interface DbAdj {
  employee_id: string
  type: string
  amount: number
  category: string | null
  note: string | null
}

export async function getOrCreatePayrollRun(month: number, year: number, userId: string): Promise<string> {
  const existing = dbGet<{ id: string }>('SELECT id FROM payroll_runs WHERE period_month = ? AND period_year = ?', [month, year])
  if (existing) return existing.id

  const id = uuidv4()
  const now = new Date().toISOString()
  dbRun(
    `INSERT INTO payroll_runs (id, period_month, period_year, status, created_by, created_at)
     VALUES (?, ?, ?, 'DRAFT', ?, ?)`,
    [id, month, year, userId, now]
  )
  return id
}

export async function calculatePayroll(
  payrollRunId: string,
  month: number,
  year: number
): Promise<PayrollPreviewEntry[]> {
  const settings = dbGet<{
    daily_rate_base: 'BASIC' | 'GROSS'
    ot_normal_multiplier: number
    ot_holiday_multiplier: number
  }>('SELECT daily_rate_base, ot_normal_multiplier, ot_holiday_multiplier FROM company_settings LIMIT 1')

  const dailyRateBase = settings?.daily_rate_base ?? 'BASIC'
  const normalOtMult = settings?.ot_normal_multiplier ?? 1.25
  const holidayOtMult = settings?.ot_holiday_multiplier ?? 1.5

  const activeEmployees = dbAll<DbEmp>(
    `SELECT id, employee_code, full_name, designation, bank_iban, wps_person_id
     FROM employees
     WHERE employment_status IN ('ACTIVE', 'PROBATION', 'ON_LEAVE')
     ORDER BY full_name`
  )

  const attendanceSummaries = await getMonthlyAttendanceSummary(month, year)
  const attMap = new Map<string, typeof attendanceSummaries[0]>()
  attendanceSummaries.forEach(a => attMap.set(a.employee_id as string, a))

  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const endDate = dayjs(startDate).endOf('month').format('YYYY-MM-DD')
  const workingDaysInMonth = dayjs(startDate).daysInMonth()

  const approvedLeaves = dbAll<DbLeaveReq>(
    `SELECT employee_id, leave_type, total_days FROM leave_requests
     WHERE status = 'APPROVED' AND start_date <= ? AND end_date >= ?`,
    [endDate, startDate]
  )

  const adjustments = dbAll<DbAdj>(
    `SELECT employee_id, type, amount, category, note FROM payroll_adjustments WHERE payroll_run_id = ?`,
    [payrollRunId]
  )

  const previewEntries: PayrollPreviewEntry[] = []

  for (const emp of activeEmployees) {
    const salary = dbGet<DbSal>(
      `SELECT basic_salary, housing_allowance, transport_allowance, food_allowance, telephone_allowance, other_allowance, gross_salary
       FROM salary_structures WHERE employee_id = ? AND is_active = 1 LIMIT 1`,
      [emp.id]
    )

    const basicSalary = salary?.basic_salary ?? 0
    const housingAllowance = salary?.housing_allowance ?? 0
    const transportAllowance = salary?.transport_allowance ?? 0
    const otherAllowances = (salary?.food_allowance ?? 0) + (salary?.telephone_allowance ?? 0) + (salary?.other_allowance ?? 0)
    const grossSalary = salary?.gross_salary ?? (basicSalary + housingAllowance + transportAllowance + otherAllowances)

    const dailyRate = getDailyRate(dailyRateBase === 'BASIC' ? basicSalary : grossSalary)
    const hourlyRate = (basicSalary / 30) / 8

    const att = attMap.get(emp.id)
    const presentDays = att ? (att.present_days as number) : workingDaysInMonth
    const absentDays = att ? (att.absent_days as number) : 0
    const normalOtHours = att ? (att.total_ot_normal as number) || 0 : 0
    const holidayOtHours = att ? (att.total_ot_holiday as number) || 0 : 0

    const empLeaves = approvedLeaves.filter(l => l.employee_id === emp.id)
    let annualLeaveDays = 0
    let sickLeave100Days = 0
    let sickLeave50Days = 0
    let sickLeaveUnpaidDays = 0

    empLeaves.forEach(l => {
      if (l.leave_type === 'ANNUAL') annualLeaveDays += l.total_days
      else if (l.leave_type === 'SICK') {
        const days = l.total_days
        if (days <= 15) sickLeave100Days += days
        else if (days <= 45) {
          sickLeave100Days += 15
          sickLeave50Days += (days - 15)
        } else {
          sickLeave100Days += 15
          sickLeave50Days += 30
          sickLeaveUnpaidDays += (days - 45)
        }
      }
    })

    const normalOtAmount = calculateOvertimeAmount(hourlyRate, normalOtHours, normalOtMult)
    const holidayOtAmount = calculateOvertimeAmount(hourlyRate, holidayOtHours, holidayOtMult)

    const absentDeduction = round2(absentDays * dailyRate)
    const sickLeaveDeduction = calculateSickLeaveDeduction(basicSalary, sickLeave50Days, sickLeaveUnpaidDays)

    const empAdj = adjustments.filter(a => a.employee_id === emp.id)
    const manualAdditions = empAdj.filter(a => a.type === 'ADDITION').reduce((sum, a) => sum + a.amount, 0)
    const manualAdditionsNote = empAdj.filter(a => a.type === 'ADDITION').map(a => a.note || a.category).join(', ')
    const manualDeductions = empAdj.filter(a => a.type === 'DEDUCTION').reduce((sum, a) => sum + a.amount, 0)
    const manualDeductionsNote = empAdj.filter(a => a.type === 'DEDUCTION').map(a => a.note || a.category).join(', ')

    const totalEarnings = round2(grossSalary + normalOtAmount + holidayOtAmount + manualAdditions)
    const totalDeductions = round2(absentDeduction + sickLeaveDeduction + manualDeductions)
    const netSalary = round2(Math.max(0, totalEarnings - totalDeductions))

    const payslipData = `${payrollRunId}:${emp.id}:${netSalary}:${totalEarnings}:${totalDeductions}`
    const payslipHash = crypto.createHash('sha256').update(payslipData).digest('hex')

    previewEntries.push({
      employeeId: emp.id,
      employeeCode: emp.employee_code,
      fullName: emp.full_name,
      designation: emp.designation,
      basicSalary,
      housingAllowance,
      transportAllowance,
      otherAllowances,
      grossSalary,
      workingDays: workingDaysInMonth,
      presentDays,
      absentDays,
      annualLeaveDays,
      sickLeave100Days,
      sickLeave50Days,
      sickLeaveUnpaidDays,
      normalOtHours,
      holidayOtHours,
      fridayOtHours: 0,
      normalOtAmount,
      holidayOtAmount,
      absentDeduction,
      sickLeaveDeduction,
      lateDeduction: 0,
      manualAdditions,
      manualAdditionsNote,
      manualDeductions,
      manualDeductionsNote,
      totalEarnings,
      totalDeductions,
      netSalary,
      iban: emp.bank_iban || '',
      wpsPersonId: emp.wps_person_id || emp.employee_code,
      payslipHash
    })
  }

  return previewEntries
}

export async function finalizePayroll(
  payrollRunId: string,
  entries: PayrollPreviewEntry[],
  salaryDate: string,
  userId: string
): Promise<boolean> {
  const totals = entries.reduce(
    (acc, e) => ({
      gross: acc.gross + e.grossSalary,
      deductions: acc.deductions + e.totalDeductions,
      net: acc.net + e.netSalary
    }),
    { gross: 0, deductions: 0, net: 0 }
  )

  const now = new Date().toISOString()

  dbRun(`DELETE FROM payroll_entries WHERE payroll_run_id = ?`, [payrollRunId])

  for (const entry of entries) {
    dbRun(`
      INSERT INTO payroll_entries (
        id, payroll_run_id, employee_id, basic_salary, housing_allowance,
        transport_allowance, other_allowances, gross_salary, working_days,
        present_days, absent_days, annual_leave_days, sick_leave_100_days,
        sick_leave_50_days, sick_leave_unpaid_days, normal_ot_hours,
        holiday_ot_hours, friday_ot_hours, normal_ot_amount, holiday_ot_amount,
        absent_deduction, sick_leave_deduction, late_deduction, manual_additions,
        manual_additions_note, manual_deductions, manual_deductions_note,
        total_earnings, total_deductions, net_salary, iban, wps_person_id, payslip_hash
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `, [
      uuidv4(), payrollRunId, entry.employeeId, entry.basicSalary, entry.housingAllowance,
      entry.transportAllowance, entry.otherAllowances, entry.grossSalary, entry.workingDays,
      entry.presentDays, entry.absentDays, entry.annualLeaveDays, entry.sickLeave100Days,
      entry.sickLeave50Days, entry.sickLeaveUnpaidDays, entry.normalOtHours,
      entry.holidayOtHours, entry.fridayOtHours, entry.normalOtAmount, entry.holidayOtAmount,
      entry.absentDeduction, entry.sickLeaveDeduction, entry.lateDeduction, entry.manualAdditions,
      entry.manualAdditionsNote || null, entry.manualDeductions, entry.manualDeductionsNote || null,
      entry.totalEarnings, entry.totalDeductions, entry.netSalary, entry.iban,
      entry.wpsPersonId, entry.payslipHash
    ])
  }

  dbRun(`
    UPDATE payroll_runs
    SET status = 'FINALIZED', total_employees = ?, total_gross = ?, total_deductions = ?,
        total_net = ?, salary_date = ?, finalized_by = ?, finalized_at = ?
    WHERE id = ?
  `, [entries.length, totals.gross, totals.deductions, totals.net, salaryDate, userId, now, payrollRunId])

  return true
}

export async function addAdjustment(data: {
  payrollRunId: string
  employeeId: string
  type: 'ADDITION' | 'DEDUCTION'
  category?: string
  amount: number
  note?: string
  userId: string
}): Promise<string> {
  const id = uuidv4()
  const now = new Date().toISOString()
  dbRun(`
    INSERT INTO payroll_adjustments (id, payroll_run_id, employee_id, type, category, amount, note, applied_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, data.payrollRunId, data.employeeId, data.type, data.category || null, data.amount, data.note || null, data.userId, now])
  return id
}

export async function generateWpsSif(payrollRunId: string): Promise<string> {
  const run = dbGet<{ period_month: number; period_year: number; salary_date: string; total_employees: number; total_net: number; company_id?: string }>(
    'SELECT period_month, period_year, salary_date, total_employees, total_net, company_id FROM payroll_runs WHERE id = ?',
    [payrollRunId]
  )
  if (!run) throw new Error('Payroll run not found')

  const company = run?.company_id
    ? dbGet<{ wps_employer_id: string; wps_agent_id: string }>('SELECT wps_employer_id, wps_agent_id FROM companies WHERE id = ?', [run.company_id])
    : dbGet<{ wps_employer_id: string; wps_agent_id: string }>('SELECT wps_employer_id, wps_agent_id FROM company_settings LIMIT 1')

  const employerId = company?.wps_employer_id || 'MOL123456789'
  const bankBic = company?.wps_agent_id || 'EBILAEADXXX'

  const entries = dbAll<{
    wps_person_id: string
    iban: string
    basic_salary: number
    housing_allowance: number
    transport_allowance: number
    other_allowances: number
    manual_additions: number
    absent_deduction: number
    sick_leave_deduction: number
    manual_deductions: number
    net_salary: number
    present_days: number
    absent_days: number
  }>('SELECT * FROM payroll_entries WHERE payroll_run_id = ?', [payrollRunId])

  const salaryDate = run.salary_date || dayjs().endOf('month').format('YYYY-MM-DD')
  const formattedSalaryDate = dayjs(salaryDate).format('YYYYMMDD')
  const createdDate = dayjs().format('YYYYMMDD')
  const createdTime = dayjs().format('HHmm')

  const header = `SCR,${employerId},${bankBic},${createdDate},${createdTime},${formattedSalaryDate},${entries.length},${run.total_net.toFixed(2)},AED,`

  const bodyLines = entries.map(e => {
    const personId = (e.wps_person_id || '').padEnd(14, ' ')
    const iban = (e.iban || '').padEnd(23, ' ')
    const fixedPay = (e.basic_salary + e.housing_allowance + e.transport_allowance + e.other_allowances).toFixed(2)
    const variablePay = (e.manual_additions).toFixed(2)
    const totalDeductions = (e.absent_deduction + e.sick_leave_deduction + e.manual_deductions).toFixed(2)
    const daysOff = e.absent_days

    return `EDR,${personId},${iban},${fixedPay},${variablePay},${totalDeductions},${e.net_salary.toFixed(2)},${daysOff},0`
  })

  const sifContent = [header, ...bodyLines].join('\r\n')

  const downloadsDir = app.getPath('downloads')
  const filename = `${employerId}_${formattedSalaryDate}_${createdTime}.sif`
  const filePath = path.join(downloadsDir, filename)

  fs.writeFileSync(filePath, sifContent, 'utf-8')
  try {
    shell.showItemInFolder(filePath)
  } catch {}

  dbRun(`UPDATE payroll_runs SET status = 'SIF_EXPORTED' WHERE id = ?`, [payrollRunId])

  return filePath
}

export async function listPayrollRuns() {
  return dbAll('SELECT * FROM payroll_runs ORDER BY period_year DESC, period_month DESC')
}

export async function getPayrollEntries(payrollRunId: string) {
  return dbAll(`
    SELECT pe.*, e.employee_code, e.full_name, e.designation
    FROM payroll_entries pe
    JOIN employees e ON e.id = pe.employee_id
    WHERE pe.payroll_run_id = ?
    ORDER BY e.full_name
  `, [payrollRunId])
}
