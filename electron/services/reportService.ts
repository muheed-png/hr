/**
 * AMC HR — Report Service (sql.js version)
 */

import ExcelJS from 'exceljs'
import { dbGet, dbAll } from '../db/connection'
import { formatAED } from '../utils/uaeLaw'
import path from 'path'
import { app, shell } from 'electron'
import fs from 'fs'
import dayjs from 'dayjs'

export async function getPayslipData(payrollRunId: string, employeeId: string) {
  const run = dbGet<{ period_month: number; period_year: number; salary_date: string }>(
    'SELECT period_month, period_year, salary_date FROM payroll_runs WHERE id = ?',
    [payrollRunId]
  )

  const entry = dbGet<Record<string, unknown>>(
    'SELECT * FROM payroll_entries WHERE payroll_run_id = ? AND employee_id = ?',
    [payrollRunId, employeeId]
  )

  const employee = dbGet<{ full_name: string; employee_code: string; designation: string; department_id: string }>(
    'SELECT full_name, employee_code, designation, department_id FROM employees WHERE id = ?',
    [employeeId]
  )

  const settings = dbGet<{ company_name: string; license_number: string }>(
    'SELECT company_name, license_number FROM company_settings LIMIT 1'
  )

  if (!entry || !employee) return null

  return {
    run,
    entry: {
      id: entry.id,
      basicSalary: entry.basic_salary,
      housingAllowance: entry.housing_allowance,
      transportAllowance: entry.transport_allowance,
      otherAllowances: entry.other_allowances,
      grossSalary: entry.gross_salary,
      workingDays: entry.working_days,
      presentDays: entry.present_days,
      absentDays: entry.absent_days,
      annualLeaveDays: entry.annual_leave_days,
      sickLeave100Days: entry.sick_leave_100_days,
      sickLeave50Days: entry.sick_leave_50_days,
      sickLeaveUnpaidDays: entry.sick_leave_unpaid_days,
      normalOtHours: entry.normal_ot_hours,
      normalOtAmount: entry.normal_ot_amount,
      holidayOtHours: entry.holiday_ot_hours,
      holidayOtAmount: entry.holiday_ot_amount,
      absentDeduction: entry.absent_deduction,
      sickLeaveDeduction: entry.sick_leave_deduction,
      lateDeduction: entry.late_deduction,
      manualAdditions: entry.manual_additions,
      manualAdditionsNote: entry.manual_additions_note,
      manualDeductions: entry.manual_deductions,
      manualDeductionsNote: entry.manual_deductions_note,
      totalEarnings: entry.total_earnings,
      totalDeductions: entry.total_deductions,
      netSalary: entry.net_salary,
      iban: entry.iban,
      payslipHash: entry.payslip_hash
    },
    employee: {
      fullName: employee.full_name,
      employeeCode: employee.employee_code,
      designation: employee.designation
    },
    settings: {
      companyName: settings?.company_name || 'AMC Medical Centre',
      licenseNumber: settings?.license_number || ''
    }
  }
}

export async function getAllPayslipData(payrollRunId: string) {
  const entries = dbAll<{ employee_id: string }>(
    'SELECT employee_id FROM payroll_entries WHERE payroll_run_id = ?',
    [payrollRunId]
  )

  const results = []
  for (const e of entries) {
    const data = await getPayslipData(payrollRunId, e.employee_id)
    if (data) results.push(data)
  }
  return results
}

export async function generatePayrollExcel(payrollRunId: string): Promise<string> {
  const run = dbGet<{ period_month: number; period_year: number; status: string; salary_date: string }>(
    'SELECT period_month, period_year, status, salary_date FROM payroll_runs WHERE id = ?',
    [payrollRunId]
  )
  if (!run) throw new Error('Payroll run not found')

  const entries = dbAll<Record<string, unknown>>(`
    SELECT pe.*, e.employee_code, e.full_name, e.designation, d.name as dept_name
    FROM payroll_entries pe
    JOIN employees e ON e.id = pe.employee_id
    LEFT JOIN departments d ON d.id = e.department_id
    WHERE pe.payroll_run_id = ?
    ORDER BY e.full_name
  `, [payrollRunId])

  const settings = dbGet<{ company_name: string }>('SELECT company_name FROM company_settings LIMIT 1')

  const wb = new ExcelJS.Workbook()
  wb.creator = 'AMC HR & Payroll System'
  wb.created = new Date()

  const monthName = dayjs(`${run.period_year}-${String(run.period_month).padStart(2, '0')}-01`).format('MMMM YYYY')

  const ws = wb.addWorksheet(`Payroll ${monthName}`)

  ws.mergeCells('A1:Q1')
  ws.getCell('A1').value = `${settings?.company_name || 'AMC Medical Centre'} — Payroll Summary (${monthName})`
  ws.getCell('A1').font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFF' } }
  ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E3A5F' } }
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getRow(1).height = 35

  const headers = [
    'Emp Code', 'Employee Name', 'Department', 'Designation',
    'Basic Salary', 'Housing', 'Transport', 'Other All.', 'Gross Salary',
    'Working Days', 'Present', 'Absent', 'Normal OT (h)', 'OT Amount',
    'Absent Ded.', 'Total Deductions', 'Net Salary'
  ]

  ws.addRow([])
  const headerRow = ws.addRow(headers)
  headerRow.height = 24
  headerRow.eachCell(cell => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '2D4B75' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
  })

  entries.forEach(e => {
    const row = ws.addRow([
      e.employee_code,
      e.full_name,
      e.dept_name || '—',
      e.designation,
      e.basic_salary,
      e.housing_allowance,
      e.transport_allowance,
      e.other_allowances,
      e.gross_salary,
      e.working_days,
      e.present_days,
      e.absent_days,
      e.normal_ot_hours,
      e.normal_ot_amount,
      e.absent_deduction,
      e.total_deductions,
      e.net_salary
    ])

    const numCols = [5, 6, 7, 8, 9, 14, 15, 16, 17]
    numCols.forEach(colIdx => {
      row.getCell(colIdx).numFmt = '#,##0.00'
    })
  })

  ws.columns.forEach(col => {
    let maxLen = 12
    col.eachCell!({ includeEmpty: true }, cell => {
      const len = String(cell.value || '').length
      if (len > maxLen) maxLen = Math.min(len + 2, 40)
    })
    col.width = maxLen
  })

  const downloadsDir = app.getPath('downloads')
  const filename = `Payroll_Summary_${run.period_year}_${String(run.period_month).padStart(2, '0')}.xlsx`
  const filePath = path.join(downloadsDir, filename)

  await wb.xlsx.writeFile(filePath)
  try {
    shell.showItemInFolder(filePath)
  } catch {}
  return filePath
}
