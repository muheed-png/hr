/**
 * AMC HR — Employee Service
 * All queries use the sql.js helpers (dbRun / dbGet / dbAll).
 */

import { v4 as uuidv4 } from 'uuid'
import dayjs from 'dayjs'
import ExcelJS from 'exceljs'
import * as XLSX from 'xlsx'
import path from 'path'
import { app } from 'electron'
import fs from 'fs'
import { dbRun, dbGet, dbAll } from '../db/connection'

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────
interface DbEmployee {
  id: string; employee_code: string; full_name: string; full_name_ar: string | null
  nationality: string; date_of_birth: string | null; gender: string | null
  marital_status: string | null; religion: string | null
  personal_email: string | null; personal_phone: string | null
  emergency_contact: string | null; emergency_phone: string | null
  department_id: string | null; designation: string; contract_type: string
  employment_status: string; date_of_joining: string
  probation_end_date: string | null; contract_end_date: string | null
  date_of_termination: string | null; termination_reason: string | null
  emirates_id: string | null; emirates_id_expiry: string | null
  passport_number: string | null; passport_expiry: string | null
  visa_number: string | null; visa_type: string | null; visa_expiry: string | null; visa_sponsor: string | null
  labour_card_number: string | null; labour_card_expiry: string | null
  work_permit_number: string | null; work_permit_expiry: string | null
  healthcare_license_number: string | null; license_authority: string | null
  license_category: string | null; license_expiry: string | null; license_specialty: string | null
  malpractice_insurer: string | null; malpractice_policy_number: string | null; malpractice_expiry: string | null
  bls_acls_cert_type: string | null; bls_acls_expiry: string | null
  bank_iban: string | null; bank_name: string | null; bank_routing_code: string | null; wps_person_id: string | null
  notes: string | null; created_at: string; updated_at: string
}

interface DbDept { id: string; name: string; name_ar: string | null }
interface DbSalary {
  id: string; employee_id: string; basic_salary: number; housing_allowance: number
  transport_allowance: number; food_allowance: number; telephone_allowance: number
  other_allowance: number; other_allowance_label: string | null; gross_salary: number
  effective_from: string; is_active: number
}

function mapEmployee(emp: DbEmployee, dept: DbDept | null, salary: DbSalary | null) {
  return {
    id: emp.id,
    employeeCode: emp.employee_code,
    fullName: emp.full_name,
    fullNameAr: emp.full_name_ar,
    nationality: emp.nationality,
    dateOfBirth: emp.date_of_birth,
    gender: emp.gender,
    maritalStatus: emp.marital_status,
    religion: emp.religion,
    personalEmail: emp.personal_email,
    personalPhone: emp.personal_phone,
    emergencyContact: emp.emergency_contact,
    emergencyPhone: emp.emergency_phone,
    departmentId: emp.department_id,
    department: dept ? { id: dept.id, name: dept.name } : null,
    designation: emp.designation,
    contractType: emp.contract_type,
    employmentStatus: emp.employment_status,
    dateOfJoining: emp.date_of_joining,
    probationEndDate: emp.probation_end_date,
    contractEndDate: emp.contract_end_date,
    dateOfTermination: emp.date_of_termination,
    terminationReason: emp.termination_reason,
    emiratesId: emp.emirates_id,
    emiratesIdExpiry: emp.emirates_id_expiry,
    passportNumber: emp.passport_number,
    passportExpiry: emp.passport_expiry,
    visaNumber: emp.visa_number,
    visaType: emp.visa_type,
    visaExpiry: emp.visa_expiry,
    visaSponsor: emp.visa_sponsor,
    labourCardNumber: emp.labour_card_number,
    labourCardExpiry: emp.labour_card_expiry,
    workPermitNumber: emp.work_permit_number,
    workPermitExpiry: emp.work_permit_expiry,
    healthcareLicenseNumber: emp.healthcare_license_number,
    licenseAuthority: emp.license_authority,
    licenseCategory: emp.license_category,
    licenseExpiry: emp.license_expiry,
    licenseSpecialty: emp.license_specialty,
    malpracticeInsurer: emp.malpractice_insurer,
    malpracticePolicyNumber: emp.malpractice_policy_number,
    malpracticeExpiry: emp.malpractice_expiry,
    blsAclsCertType: emp.bls_acls_cert_type,
    blsAclsExpiry: emp.bls_acls_expiry,
    bankIban: emp.bank_iban,
    bankName: emp.bank_name,
    bankRoutingCode: emp.bank_routing_code,
    wpsPersonId: emp.wps_person_id,
    notes: emp.notes,
    salary: salary ? {
      basicSalary: salary.basic_salary,
      housingAllowance: salary.housing_allowance,
      transportAllowance: salary.transport_allowance,
      foodAllowance: salary.food_allowance,
      telephoneAllowance: salary.telephone_allowance,
      otherAllowance: salary.other_allowance,
      otherAllowanceLabel: salary.other_allowance_label,
      grossSalary: salary.gross_salary
    } : null
  }
}

// ─────────────────────────────────────────────────────────────
// List employees with optional filters
// ─────────────────────────────────────────────────────────────
export async function listEmployees(opts: {
  search?: string; departmentId?: string; status?: string
  limit?: number; offset?: number
} = {}) {
  const { search, departmentId, status, limit = 100, offset = 0 } = opts

  const conditions: string[] = []
  const params: (string | number)[] = []

  if (search) {
    conditions.push(`(e.full_name LIKE ? OR e.employee_code LIKE ? OR e.emirates_id LIKE ?)`)
    params.push(`%${search}%`, `%${search}%`, `%${search}%`)
  }
  if (departmentId) { conditions.push(`e.department_id = ?`); params.push(departmentId) }
  if (opts.companyId) { conditions.push(`e.company_id = ?`); params.push(opts.companyId) }
  if (status) { conditions.push(`e.employment_status = ?`); params.push(status) }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const countRow = dbGet<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM employees e ${where}`, params
  )
  const total = countRow?.cnt ?? 0

  const employees = dbAll<DbEmployee>(
    `SELECT e.* FROM employees e ${where} ORDER BY e.full_name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  )

  const result = employees.map(emp => {
    const dept = emp.department_id
      ? dbGet<DbDept>('SELECT * FROM departments WHERE id = ?', [emp.department_id])
      : null
    const salary = dbGet<DbSalary>(
      'SELECT * FROM salary_structures WHERE employee_id = ? AND is_active = 1 LIMIT 1',
      [emp.id]
    )
    return mapEmployee(emp, dept, salary)
  })

  return { employees: result, total }
}

// ─────────────────────────────────────────────────────────────
// Get single employee by ID
// ─────────────────────────────────────────────────────────────
export async function getEmployeeById(id: string) {
  const emp = dbGet<DbEmployee>('SELECT * FROM employees WHERE id = ?', [id])
  if (!emp) return null
  const dept = emp.department_id
    ? dbGet<DbDept>('SELECT * FROM departments WHERE id = ?', [emp.department_id])
    : null
  const salary = dbGet<DbSalary>(
    'SELECT * FROM salary_structures WHERE employee_id = ? AND is_active = 1 LIMIT 1',
    [emp.id]
  )
  return mapEmployee(emp, dept, salary)
}

// ─────────────────────────────────────────────────────────────
// Create employee + salary structure
// ─────────────────────────────────────────────────────────────
export async function createEmployee(
  data: Record<string, string | number | null | undefined>,
  salaryData: {
    basicSalary: number; housingAllowance?: number; transportAllowance?: number
    foodAllowance?: number; telephoneAllowance?: number; otherAllowance?: number
    otherAllowanceLabel?: string
  }
) {
  const id = uuidv4()
  const now = new Date().toISOString()

  dbRun(`
    INSERT INTO employees (
      id, employee_code, full_name, full_name_ar, nationality, date_of_birth,
      gender, marital_status, religion, personal_email, personal_phone,
      emergency_contact, emergency_phone, department_id, designation,
      contract_type, employment_status, date_of_joining, probation_end_date,
      contract_end_date, emirates_id, emirates_id_expiry, passport_number,
      passport_expiry, visa_number, visa_type, visa_expiry, visa_sponsor,
      labour_card_number, labour_card_expiry, work_permit_number, work_permit_expiry,
      healthcare_license_number, license_authority, license_category, license_expiry,
      license_specialty, malpractice_insurer, malpractice_policy_number, malpractice_expiry,
      bls_acls_cert_type, bls_acls_expiry, bank_iban, bank_name, bank_routing_code,
      wps_person_id, notes, created_at, updated_at
    ) VALUES (
      ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
    )
  `, [
    id, data.employeeCode, data.fullName, data.fullNameAr ?? null, data.nationality,
    data.dateOfBirth ?? null, data.gender ?? null, data.maritalStatus ?? null,
    data.religion ?? null, data.personalEmail ?? null, data.personalPhone ?? null,
    data.emergencyContact ?? null, data.emergencyPhone ?? null, data.departmentId ?? null,
    data.designation, data.contractType ?? 'UNLIMITED', data.employmentStatus ?? 'PROBATION',
    data.dateOfJoining, data.probationEndDate ?? null, data.contractEndDate ?? null,
    data.emiratesId ?? null, data.emiratesIdExpiry ?? null,
    data.passportNumber ?? null, data.passportExpiry ?? null,
    data.visaNumber ?? null, data.visaType ?? null, data.visaExpiry ?? null, data.visaSponsor ?? null,
    data.labourCardNumber ?? null, data.labourCardExpiry ?? null,
    data.workPermitNumber ?? null, data.workPermitExpiry ?? null,
    data.healthcareLicenseNumber ?? null, data.licenseAuthority ?? null,
    data.licenseCategory ?? null, data.licenseExpiry ?? null, data.licenseSpecialty ?? null,
    data.malpracticeInsurer ?? null, data.malpracticePolicyNumber ?? null, data.malpracticeExpiry ?? null,
    data.blsAclsCertType ?? null, data.blsAclsExpiry ?? null,
    data.bankIban ?? null, data.bankName ?? null, data.bankRoutingCode ?? null,
    data.wpsPersonId ?? null, data.notes ?? null, now, now
  ])

  // Create salary structure
  const gross = (salaryData.basicSalary ?? 0) + (salaryData.housingAllowance ?? 0) +
    (salaryData.transportAllowance ?? 0) + (salaryData.foodAllowance ?? 0) +
    (salaryData.telephoneAllowance ?? 0) + (salaryData.otherAllowance ?? 0)

  dbRun(`
    INSERT INTO salary_structures (
      id, employee_id, basic_salary, housing_allowance, transport_allowance,
      food_allowance, telephone_allowance, other_allowance, other_allowance_label,
      gross_salary, effective_from, is_active, created_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?)
  `, [
    uuidv4(), id, salaryData.basicSalary ?? 0, salaryData.housingAllowance ?? 0,
    salaryData.transportAllowance ?? 0, salaryData.foodAllowance ?? 0,
    salaryData.telephoneAllowance ?? 0, salaryData.otherAllowance ?? 0,
    salaryData.otherAllowanceLabel ?? null, gross,
    data.dateOfJoining as string ?? dayjs().format('YYYY-MM-DD'), now
  ])

  return getEmployeeById(id)
}

// ─────────────────────────────────────────────────────────────
// Update employee
// ─────────────────────────────────────────────────────────────
export async function updateEmployee(
  id: string,
  data: Record<string, string | number | null | undefined>
) {
  const now = new Date().toISOString()
  const camelToSnake: Record<string, string> = {
    fullName: 'full_name', fullNameAr: 'full_name_ar', dateOfBirth: 'date_of_birth',
    maritalStatus: 'marital_status', personalEmail: 'personal_email',
    personalPhone: 'personal_phone', emergencyContact: 'emergency_contact',
    emergencyPhone: 'emergency_phone', departmentId: 'department_id',
    contractType: 'contract_type', dateOfJoining: 'date_of_joining',
    probationEndDate: 'probation_end_date', contractEndDate: 'contract_end_date',
    emiratesId: 'emirates_id', emiratesIdExpiry: 'emirates_id_expiry',
    passportNumber: 'passport_number', passportExpiry: 'passport_expiry',
    visaNumber: 'visa_number', visaType: 'visa_type', visaExpiry: 'visa_expiry',
    visaSponsor: 'visa_sponsor', labourCardNumber: 'labour_card_number',
    labourCardExpiry: 'labour_card_expiry', workPermitNumber: 'work_permit_number',
    workPermitExpiry: 'work_permit_expiry',
    healthcareLicenseNumber: 'healthcare_license_number',
    licenseAuthority: 'license_authority', licenseCategory: 'license_category',
    licenseExpiry: 'license_expiry', licenseSpecialty: 'license_specialty',
    malpracticeInsurer: 'malpractice_insurer',
    malpracticePolicyNumber: 'malpractice_policy_number',
    malpracticeExpiry: 'malpractice_expiry',
    blsAclsCertType: 'bls_acls_cert_type', blsAclsExpiry: 'bls_acls_expiry',
    bankIban: 'bank_iban', bankName: 'bank_name', bankRoutingCode: 'bank_routing_code',
    wpsPersonId: 'wps_person_id'
  }

  const setClauses: string[] = ['updated_at = ?']
  const params: (string | number | null)[] = [now]

  for (const [camel, snake] of Object.entries(camelToSnake)) {
    if (camel in data) {
      setClauses.push(`${snake} = ?`)
      params.push(data[camel] as string | null ?? null)
    }
  }

  if (setClauses.length > 1) {
    params.push(id)
    dbRun(`UPDATE employees SET ${setClauses.join(', ')} WHERE id = ?`, params as (string | number | null)[])
  }

  return getEmployeeById(id)
}

// ─────────────────────────────────────────────────────────────
// Terminate employee
// ─────────────────────────────────────────────────────────────
export async function terminateEmployee(id: string, data: {
  dateOfTermination: string; terminationReason?: string
}) {
  const now = new Date().toISOString()
  dbRun(
    `UPDATE employees SET employment_status = 'TERMINATED', date_of_termination = ?,
     termination_reason = ?, updated_at = ? WHERE id = ?`,
    [data.dateOfTermination, data.terminationReason ?? null, now, id]
  )
  return getEmployeeById(id)
}

// ─────────────────────────────────────────────────────────────
// Update salary structure
// ─────────────────────────────────────────────────────────────
export async function updateSalaryStructure(employeeId: string, data: {
  basicSalary: number; housingAllowance?: number; transportAllowance?: number
  foodAllowance?: number; telephoneAllowance?: number; otherAllowance?: number
  otherAllowanceLabel?: string; effectiveFrom?: string
}) {
  const now = new Date().toISOString()
  dbRun('UPDATE salary_structures SET is_active = 0 WHERE employee_id = ?', [employeeId])

  const gross = (data.basicSalary ?? 0) + (data.housingAllowance ?? 0) +
    (data.transportAllowance ?? 0) + (data.foodAllowance ?? 0) +
    (data.telephoneAllowance ?? 0) + (data.otherAllowance ?? 0)

  dbRun(`
    INSERT INTO salary_structures (
      id, employee_id, basic_salary, housing_allowance, transport_allowance,
      food_allowance, telephone_allowance, other_allowance, other_allowance_label,
      gross_salary, effective_from, is_active, created_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?)
  `, [
    uuidv4(), employeeId, data.basicSalary, data.housingAllowance ?? 0,
    data.transportAllowance ?? 0, data.foodAllowance ?? 0,
    data.telephoneAllowance ?? 0, data.otherAllowance ?? 0,
    data.otherAllowanceLabel ?? null, gross,
    data.effectiveFrom ?? dayjs().format('YYYY-MM-DD'), now
  ])

  return getEmployeeById(employeeId)
}

// ─────────────────────────────────────────────────────────────
// Document expiry alerts
// ─────────────────────────────────────────────────────────────
export async function getExpiryAlerts() {
  const employees = dbAll<DbEmployee>(
    `SELECT * FROM employees WHERE employment_status IN ('ACTIVE','PROBATION','ON_LEAVE')
     ORDER BY full_name`
  )

  const alerts: Array<{
    employeeId: string; employeeCode: string; fullName: string; department: string
    label: string; expiryDate: string; status: string; daysRemaining: number
  }> = []

  const DOC_FIELDS: [string, string][] = [
    ['emirates_id_expiry', 'Emirates ID'],
    ['passport_expiry', 'Passport'],
    ['visa_expiry', 'Visa'],
    ['labour_card_expiry', 'Labour Card'],
    ['work_permit_expiry', 'Work Permit'],
    ['license_expiry', 'Healthcare License'],
    ['malpractice_expiry', 'Malpractice Insurance'],
    ['bls_acls_expiry', 'BLS/ACLS Certificate']
  ]

  for (const emp of employees) {
    const dept = emp.department_id
      ? dbGet<DbDept>('SELECT name FROM departments WHERE id = ?', [emp.department_id])
      : null

    for (const [field, label] of DOC_FIELDS) {
      const expiryDate = (emp as Record<string, string | null>)[field]
      if (!expiryDate) continue

      const days = dayjs(expiryDate).diff(dayjs(), 'day')
      if (days > 90) continue // Not due yet

      let status = 'OK'
      if (days < 0) status = 'EXPIRED'
      else if (days <= 30) status = 'CRITICAL'
      else if (days <= 60) status = 'WARNING'
      else if (days <= 90) status = 'CAUTION'

      alerts.push({
        employeeId: emp.id,
        employeeCode: emp.employee_code,
        fullName: emp.full_name,
        department: dept?.name ?? 'Unknown',
        label,
        expiryDate,
        status,
        daysRemaining: days
      })
    }
  }

  return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining)
}

// ─────────────────────────────────────────────────────────────
// Dashboard statistics
// ─────────────────────────────────────────────────────────────
export async function getDashboardStats() {
  const active = dbGet<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM employees WHERE employment_status IN ('ACTIVE','PROBATION')`
  )
  const onLeave = dbGet<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM employees WHERE employment_status = 'ON_LEAVE'`
  )
  const today = dayjs().format('YYYY-MM-DD')
  const leaveToday = dbGet<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM leave_requests
     WHERE status = 'APPROVED' AND start_date <= ? AND end_date >= ?`,
    [today, today]
  )

  return {
    activeEmployees: active?.cnt ?? 0,
    onLeave: leaveToday?.cnt ?? 0,
    totalTerminated: (dbGet<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM employees WHERE employment_status = 'TERMINATED'`))?.cnt ?? 0
  }
}

// ─────────────────────────────────────────────────────────────
// Staff Register Excel Export (.xlsx)
// ─────────────────────────────────────────────────────────────
export async function exportStaffRegisterExcel(): Promise<string> {
  const { employees } = await listEmployees({ limit: 10000 })
  const settings = dbGet<{ company_name: string }>('SELECT company_name FROM company_settings LIMIT 1')

  const wb = new ExcelJS.Workbook()
  wb.creator = 'AMC HR & Payroll System'
  wb.created = new Date()

  const ws = wb.addWorksheet('Staff Register')

  // Header Title Banner
  ws.mergeCells('A1:AB1')
  const titleCell = ws.getCell('A1')
  titleCell.value = `${settings?.company_name || 'AMC Medical Centre'} — Master Staff Register (${dayjs().format('DD MMMM YYYY')})`
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFF' } }
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E3A5F' } }
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getRow(1).height = 36

  const headers = [
    'Emp Code', 'Full Name (EN)', 'Full Name (AR)', 'Nationality', 'Department',
    'Designation', 'Contract Type', 'Date of Joining', 'Basic Salary (AED)',
    'Housing Allowance', 'Transport Allowance', 'Other Allowance', 'Gross Salary (AED)',
    'Emirates ID', 'EID Expiry', 'Passport No.', 'Passport Expiry',
    'Visa No.', 'Visa Expiry', 'Labour Card No.', 'Healthcare License No.',
    'License Authority', 'License Expiry', 'Bank IBAN', 'Bank Name',
    'WPS Person ID', 'Employment Status', 'Personal Email'
  ]

  ws.addRow([])
  const headerRow = ws.addRow(headers)
  headerRow.height = 25
  headerRow.eachCell(cell => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '2D4B75' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
  })

  employees.forEach(e => {
    const row = ws.addRow([
      e.employeeCode,
      e.fullName,
      e.fullNameAr || '—',
      e.nationality,
      e.department?.name || 'Unassigned',
      e.designation,
      e.contractType,
      e.dateOfJoining ? dayjs(e.dateOfJoining).format('DD/MM/YYYY') : '—',
      e.salary?.basicSalary || 0,
      e.salary?.housingAllowance || 0,
      e.salary?.transportAllowance || 0,
      (e.salary?.foodAllowance || 0) + (e.salary?.telephoneAllowance || 0) + (e.salary?.otherAllowance || 0),
      e.salary?.grossSalary || 0,
      e.emiratesId || '—',
      e.emiratesIdExpiry ? dayjs(e.emiratesIdExpiry).format('DD/MM/YYYY') : '—',
      e.passportNumber || '—',
      e.passportExpiry ? dayjs(e.passportExpiry).format('DD/MM/YYYY') : '—',
      e.visaNumber || '—',
      e.visaExpiry ? dayjs(e.visaExpiry).format('DD/MM/YYYY') : '—',
      e.labourCardNumber || '—',
      e.healthcareLicenseNumber || '—',
      e.licenseAuthority || '—',
      e.licenseExpiry ? dayjs(e.licenseExpiry).format('DD/MM/YYYY') : '—',
      e.bankIban || '—',
      e.bankName || '—',
      e.wpsPersonId || '—',
      e.employmentStatus,
      e.personalEmail || '—'
    ])

    // Format currency columns
    const currCols = [9, 10, 11, 12, 13]
    currCols.forEach(colIdx => {
      row.getCell(colIdx).numFmt = '#,##0.00'
    })
  })

  // Auto-fit column widths
  ws.columns.forEach(col => {
    let maxLen = 12
    col.eachCell!({ includeEmpty: true }, cell => {
      const len = String(cell.value || '').length
      if (len > maxLen) maxLen = Math.min(len + 3, 45)
    })
    col.width = maxLen
  })

  const userDataPath = app.getPath('userData')
  const exportDir = path.join(userDataPath, 'staff_exports')
  if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true })

  const filePath = path.join(exportDir, `AMC_Staff_Register_${dayjs().format('YYYY-MM-DD')}.xlsx`)
  await wb.xlsx.writeFile(filePath)
  return filePath
}

// ─────────────────────────────────────────────────────────────
// Sample Excel Import Template (.xlsx)
// ─────────────────────────────────────────────────────────────
export async function generateStaffImportTemplate(): Promise<string> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'AMC HR & Payroll System'
  wb.created = new Date()

  // Sheet 1: Template Data
  const ws = wb.addWorksheet('Staff Import Template')

  const headers = [
    'Employee Code *',
    'Full Name (EN) *',
    'Full Name (AR)',
    'Nationality *',
    'Department',
    'Designation / Job Title *',
    'Contract Type (UNLIMITED/LIMITED)',
    'Date of Joining (YYYY-MM-DD) *',
    'Basic Salary (AED) *',
    'Housing Allowance (AED)',
    'Transport Allowance (AED)',
    'Other Allowances (AED)',
    'Emirates ID (784-XXXX-XXXXXXX-X)',
    'Emirates ID Expiry (YYYY-MM-DD)',
    'Passport Number',
    'Passport Expiry (YYYY-MM-DD)',
    'Visa Number',
    'Visa Expiry (YYYY-MM-DD)',
    'Healthcare License No.',
    'License Authority (DOH/DHA/MOH)',
    'License Expiry (YYYY-MM-DD)',
    'Bank IBAN (AE...)',
    'WPS MOL Person ID'
  ]

  const headerRow = ws.addRow(headers)
  headerRow.height = 28
  headerRow.eachCell(cell => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E3A5F' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  })

  // Add 3 sample rows
  const samples = [
    [
      'EMP-1001', 'Dr. Ahmed Al-Mansoori', 'د. أحمد المنصوري', 'Emirati', 'Medical',
      'Consultant Physician', 'UNLIMITED', '2023-01-15', 25000, 10000, 3000, 2000,
      '784-1985-1234567-1', '2027-01-14', 'N1234567', '2028-05-20', '201/2023/12345',
      '2026-06-30', 'DOH-P-98765', 'DOH', '2026-12-31', 'AE120330000012345678901', 'MOL1001'
    ],
    [
      'EMP-1002', 'Sarah Jenkins', 'سارة جينكينز', 'British', 'Nursing',
      'Charge Nurse', 'UNLIMITED', '2023-03-01', 12000, 4000, 1500, 500,
      '784-1990-7654321-2', '2026-02-28', 'P9876543', '2027-09-15', '201/2023/67890',
      '2025-11-30', 'DOH-N-43210', 'DOH', '2026-08-31', 'AE980330000098765432109', 'MOL1002'
    ],
    [
      'EMP-1003', 'Muhammad Usama', 'محمد أسامة', 'Pakistani', 'Administration',
      'HR Specialist', 'LIMITED', '2023-06-10', 8000, 3000, 1000, 0,
      '784-1994-4567890-3', '2026-06-09', 'A5432109', '2028-01-10', '201/2023/11223',
      '2026-04-15', '', '', '', 'AE550330000055443322110', 'MOL1003'
    ]
  ]

  samples.forEach(sample => {
    const row = ws.addRow(sample)
    const currCols = [9, 10, 11, 12]
    currCols.forEach(colIdx => row.getCell(colIdx).numFmt = '#,##0.00')
  })

  ws.columns.forEach(col => { col.width = 22 })

  // Sheet 2: Guidelines
  const wsGuide = wb.addWorksheet('Import Instructions')
  wsGuide.addRow(['AMC HR & Payroll — Staff Details Bulk Import Guidelines']).font = { size: 14, bold: true }
  wsGuide.addRow([])
  wsGuide.addRow(['Required Columns (marked with *):'])
  wsGuide.addRow(['  • Employee Code (Must be unique for each employee)'])
  wsGuide.addRow(['  • Full Name (EN) (English full name as per passport)'])
  wsGuide.addRow(['  • Nationality'])
  wsGuide.addRow(['  • Designation / Job Title'])
  wsGuide.addRow(['  • Date of Joining (Format: YYYY-MM-DD, e.g. 2024-01-15)'])
  wsGuide.addRow(['  • Basic Salary (AED) (Numeric value > 0)'])
  wsGuide.addRow([])
  wsGuide.addRow(['Optional Fields:'])
  wsGuide.addRow(['  • Department: If the specified department does not exist, it will be created automatically.'])
  wsGuide.addRow(['  • Contract Type: UNLIMITED (default) or LIMITED.'])
  wsGuide.addRow(['  • Document Expiries: YYYY-MM-DD format for Emirates ID, Passport, Visa, Healthcare License.'])
  wsGuide.addRow(['  • Bank IBAN: 23-character UAE IBAN starting with AE.'])

  wsGuide.columns.forEach(col => { col.width = 70 })

  const userDataPath = app.getPath('userData')
  const exportDir = path.join(userDataPath, 'templates')
  if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true })

  const filePath = path.join(exportDir, 'AMC_Staff_Import_Template.xlsx')
  await wb.xlsx.writeFile(filePath)
  return filePath
}

// ─────────────────────────────────────────────────────────────
// Bulk Import Staff from Uploaded Excel/CSV
// ─────────────────────────────────────────────────────────────
export async function importStaffFromExcel(rawPath: any): Promise<{
  importedCount: number
  skippedCount: number
  errorCount: number
  errors: string[]
}> {
  let filePath = typeof rawPath === 'string' ? rawPath : (rawPath?.data || rawPath?.filePath || '')
  if (typeof filePath === 'object') {
    filePath = (filePath as any)?.data || (filePath as any)?.filePath || String(filePath)
  }
  if (typeof filePath !== 'string' || !filePath || !filePath.includes('.')) {
    throw new Error(`Invalid file path: ${JSON.stringify(rawPath)}`)
  }

  const ext = filePath.split('.').pop()?.toLowerCase()
  let rows: Record<string, unknown>[] = []

  if (ext === 'csv') {
    const content = fs.readFileSync(filePath, 'utf-8')
    const parsed = XLSX.read(content, { type: 'string' })
    const ws = parsed.Sheets[parsed.SheetNames[0]]
    rows = XLSX.utils.sheet_to_json(ws)
  } else {
    const buf = fs.readFileSync(filePath)
    const wb = XLSX.read(buf, { type: 'buffer', cellDates: true })
    const ws = wb.Sheets[wb.SheetNames[0]]
    rows = XLSX.utils.sheet_to_json(ws)
  }

  let importedCount = 0
  let skippedCount = 0
  let errorCount = 0
  const errors: string[] = []

  // Pre-load departments map
  const depts = dbAll<DbDept>('SELECT id, name FROM departments')
  const deptMap = new Map<string, string>()
  depts.forEach(d => deptMap.set(d.name.toLowerCase().trim(), d.id))

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const rowNum = i + 2 // 1-based index + header row

    // Normalize keys (lower-case + remove special chars)
    const norm: Record<string, string> = {}
    for (const [k, v] of Object.entries(r)) {
      const cleanKey = k.toLowerCase().replace(/[*()]/g, '').trim()
      norm[cleanKey] = String(v ?? '').trim()
    }

    const code = norm['employee code'] || norm['code'] || norm['empid'] || norm['emp code']
    const name = norm['full name en'] || norm['full name'] || norm['name']
    const nationality = norm['nationality']
    const designation = norm['designation / job title'] || norm['designation'] || norm['job title'] || norm['title']
    const rawJoining = norm['date of joining yyyy-mm-dd'] || norm['date of joining'] || norm['joining date']
    const rawBasic = norm['basic salary aed'] || norm['basic salary'] || norm['basic']

    // Validation checks
    if (!code) { errorCount++; errors.push(`Row ${rowNum}: Missing Employee Code`); continue }
    if (!name) { errorCount++; errors.push(`Row ${rowNum} (${code}): Missing Full Name`); continue }
    if (!nationality) { errorCount++; errors.push(`Row ${rowNum} (${code}): Missing Nationality`); continue }
    if (!designation) { errorCount++; errors.push(`Row ${rowNum} (${code}): Missing Designation`); continue }
    if (!rawBasic || isNaN(parseFloat(rawBasic)) || parseFloat(rawBasic) <= 0) {
      errorCount++; errors.push(`Row ${rowNum} (${code}): Basic salary must be greater than 0`); continue
    }

    // Check if code already exists
    const existing = dbGet('SELECT id FROM employees WHERE employee_code = ?', [code])
    if (existing) {
      skippedCount++
      errors.push(`Row ${rowNum} (${code}): Skipped — Employee code already exists`)
      continue
    }

    // Parse joining date
    let joiningDate = dayjs().format('YYYY-MM-DD')
    if (rawJoining) {
      const p = dayjs(rawJoining)
      if (p.isValid()) joiningDate = p.format('YYYY-MM-DD')
    }

    // Handle Department
    let departmentId: string | null = null
    const deptName = norm['department']
    if (deptName) {
      const key = deptName.toLowerCase().trim()
      if (deptMap.has(key)) {
        departmentId = deptMap.get(key)!
      } else {
        // Create new department dynamically
        const newDeptId = uuidv4()
        dbRun('INSERT INTO departments (id, name) VALUES (?, ?)', [newDeptId, deptName.trim()])
        deptMap.set(key, newDeptId)
        departmentId = newDeptId
      }
    }

    const contractType = (norm['contract type unlimited/limited'] || norm['contract type'] || 'UNLIMITED').toUpperCase().includes('LIMITED') ? 'LIMITED' : 'UNLIMITED'

    // Document expiries helper
    const parseDate = (val?: string) => {
      if (!val) return null
      const d = dayjs(val)
      return d.isValid() ? d.format('YYYY-MM-DD') : null
    }

    try {
      await createEmployee(
        {
          employeeCode: code,
          fullName: name,
          fullNameAr: norm['full name ar'] || norm['arabic name'] || null,
          nationality,
          departmentId,
          designation,
          contractType,
          employmentStatus: 'PROBATION',
          dateOfJoining: joiningDate,
          probationEndDate: dayjs(joiningDate).add(6, 'month').format('YYYY-MM-DD'),
          emiratesId: norm['emirates id 784-xxxx-xxxxxxx-x'] || norm['emirates id'] || null,
          emiratesIdExpiry: parseDate(norm['emirates id expiry yyyy-mm-dd'] || norm['emirates id expiry']),
          passportNumber: norm['passport number'] || norm['passport no'] || null,
          passportExpiry: parseDate(norm['passport expiry yyyy-mm-dd'] || norm['passport expiry']),
          visaNumber: norm['visa number'] || norm['visa no'] || null,
          visaExpiry: parseDate(norm['visa expiry yyyy-mm-dd'] || norm['visa expiry']),
          healthcareLicenseNumber: norm['healthcare license no.'] || norm['license number'] || null,
          licenseAuthority: (norm['license authority doh/dha/moh'] || norm['license authority'] || '').toUpperCase() || null,
          licenseExpiry: parseDate(norm['license expiry yyyy-mm-dd'] || norm['license expiry']),
          bankIban: norm['bank iban ae...'] || norm['iban'] || null,
          wpsPersonId: norm['wps mol person id'] || norm['wps person id'] || code
        },
        {
          basicSalary: parseFloat(rawBasic),
          housingAllowance: parseFloat(norm['housing allowance aed'] || norm['housing allowance'] || '0') || 0,
          transportAllowance: parseFloat(norm['transport allowance aed'] || norm['transport allowance'] || '0') || 0,
          otherAllowance: parseFloat(norm['other allowances aed'] || norm['other allowances'] || '0') || 0
        }
      )
      importedCount++
    } catch (err) {
      errorCount++
      errors.push(`Row ${rowNum} (${code}): Error inserting employee — ${String(err)}`)
    }
  }

  return { importedCount, skippedCount, errorCount, errors }
}
