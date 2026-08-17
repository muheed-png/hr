/**
 * AMC HR — Attendance Service (sql.js version)
 * Native parser for UAE Clinic Biometric Attendance Export format.
 */

import { v4 as uuidv4 } from 'uuid'
import dayjs from 'dayjs'
import * as XLSX from 'xlsx'
import * as Papa from 'papaparse'
import fs from 'fs'
import path from 'path'
import { app, shell } from 'electron'
import { dbRun, dbGet, dbAll } from '../db/connection'

export interface ColumnMapping {
  employeeId: string
  date: string
  checkIn: string
  checkOut: string
  shiftHours?: string
  status?: string
}

export interface RawAttendanceRow {
  [key: string]: unknown
}

export interface BiometricEmployeeBucket {
  deviceId: string
  rawName: string
  mappedEmployee: { id: string; employeeCode: string; fullName: string; designation: string; companyId?: string } | null
  isUnmapped: boolean
  scheduledDays: number
  presentDays: number
  absentDays: number
  missingPunchCount: number
  regularHours: number
  overtimeHours: number
  totalWorkHours: number
  excusedSickLeaveDays?: number
  approvedOvertimeHours?: number
  dailyLogs: Array<{
    date: string
    checkIn: string
    checkOut: string
    exception: string
    regularHours: number
    overtimeHours: number
    totalHours: number
    status: 'PRESENT' | 'ABSENT' | 'MISSING_PUNCH' | 'WEEKEND' | 'HOLIDAY'
  }>
}

// ─────────────────────────────────────────────────────────────
// Parse HH:MM:SS or H:MM:SS into decimal hours (e.g. 191:15:03 -> 191.25)
// ─────────────────────────────────────────────────────────────
export function parseDurationToHours(raw?: unknown): number {
  if (!raw) return 0
  const str = String(raw).trim()
  if (!str || str === '-') return 0

  // Format HH:MM:SS or HH:MM
  const match = str.match(/^(-?\d+):(\d{2})(?::(\d{2}))?/)
  if (match) {
    const hours = Math.abs(parseInt(match[1], 10))
    const mins = parseInt(match[2], 10)
    const secs = match[3] ? parseInt(match[3], 10) : 0
    return Math.round((hours + mins / 60 + secs / 3600) * 100) / 100
  }

  const num = parseFloat(str)
  return isNaN(num) ? 0 : num
}

// ─────────────────────────────────────────────────────────────
// Native Parser for Biometric Multi-Row Daily Export Sheet
// Pattern: "<Full Name> (<Device_ID> : <Group> )"
// ─────────────────────────────────────────────────────────────
export async function parseBiometricAttendanceFile(filePath: string, companyId?: string): Promise<{
  summary: {
    totalEmployeesFound: number
    unmappedCount: number
    totalHoursProcessed: number
  }
  buckets: BiometricEmployeeBucket[]
}> {
  const ext = filePath.split('.').pop()?.toLowerCase()
  let rows: unknown[][] = []

  if (ext === 'csv') {
    const content = fs.readFileSync(filePath, 'utf-8')
    const result = Papa.parse<string[]>(content, { header: false, skipEmptyLines: false })
    rows = result.data
  } else {
    const buf = fs.readFileSync(filePath)
    const wb = XLSX.read(buf, { type: 'buffer', cellDates: false })
    const ws = wb.Sheets[wb.SheetNames[0]]
    rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false })
  }

  const buckets: BiometricEmployeeBucket[] = []
  let currentBucket: BiometricEmployeeBucket | null = null

  // Pre-fetch all active employees for matching
  const empQuery = companyId && companyId !== 'ALL'
    ? 'SELECT id, employee_code, full_name, designation, wps_person_id, company_id FROM employees WHERE company_id = ?'
    : 'SELECT id, employee_code, full_name, designation, wps_person_id, company_id FROM employees'
  const dbEmps = dbAll<{ id: string; employee_code: string; full_name: string; designation: string; wps_person_id: string; company_id: string }>(empQuery, companyId && companyId !== 'ALL' ? [companyId] : [])

  const empByDeviceMap = new Map<string, typeof dbEmps[0]>()
  const empByNameMap = new Map<string, typeof dbEmps[0]>()

  dbEmps.forEach(e => {
    if (e.wps_person_id) empByDeviceMap.set(e.wps_person_id.trim(), e)
    if (e.employee_code) empByDeviceMap.set(e.employee_code.replace(/^EMP-/i, '').trim(), e)
    empByNameMap.set(e.full_name.toLowerCase().trim(), e)
  })

  // Header regex: "Abdul Ghani othman mardini (142 : All Users )"
  const headerRegex = /^(.+?)\s*\(\s*(\d+)\s*:\s*(.+?)\s*\)/

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex]
    if (!row || row.length === 0) continue

    const firstCell = String(row[0] ?? '').trim()
    const fullRowText = row.map(c => String(c ?? '')).join(' ')

    // Check if header row for new employee block
    const headerMatch = firstCell.match(headerRegex) || fullRowText.match(headerRegex)
    if (headerMatch) {
      const rawName = headerMatch[1].trim()
      const deviceId = headerMatch[2].trim()

      // Match employee
      let matched = empByDeviceMap.get(deviceId)
      if (!matched) {
        matched = empByNameMap.get(rawName.toLowerCase())
      }

      currentBucket = {
        deviceId,
        rawName,
        mappedEmployee: matched ? {
          id: matched.id,
          employeeCode: matched.employee_code,
          fullName: matched.full_name,
          designation: matched.designation,
          companyId: matched.company_id
        } : null,
        isUnmapped: !matched,
        scheduledDays: 0,
        presentDays: 0,
        absentDays: 0,
        missingPunchCount: 0,
        regularHours: 0,
        overtimeHours: 0,
        totalWorkHours: 0,
        dailyLogs: []
      }
      buckets.push(currentBucket)
      continue
    }

    // Process daily log row under current employee block
    if (currentBucket) {
      // Daily log rows typically have a Date in column 0 or 1 (e.g. 2024-05-01 or 01/05/2024)
      const dateCell = String(row[0] ?? row[1] ?? '').trim()
      const d = dayjs(dateCell)

      if (d.isValid() && dateCell.length >= 8 && /\d/.test(dateCell)) {
        const formattedDate = d.format('YYYY-MM-DD')
        const inPunch = String(row[6] ?? '').trim()
        const outPunch = String(row[7] ?? '').trim()
        const exceptionText = String(row[8] ?? '').trim()
        const regHours = parseDurationToHours(row[9])
        const otHours = parseDurationToHours(row[10])
        const totHours = parseDurationToHours(row[11]) || (regHours + otHours)

        let status: 'PRESENT' | 'ABSENT' | 'MISSING_PUNCH' | 'WEEKEND' | 'HOLIDAY' = 'PRESENT'

        if (exceptionText.toLowerCase().includes('absence') || (inPunch === '-' && outPunch === '-')) {
          status = 'ABSENT'
          currentBucket.absentDays++
        } else if (exceptionText.toLowerCase().includes('missing punch') || inPunch === '-' || outPunch === '-') {
          status = 'MISSING_PUNCH'
          currentBucket.missingPunchCount++
          currentBucket.presentDays++
        } else {
          status = 'PRESENT'
          currentBucket.presentDays++
        }

        currentBucket.scheduledDays++
        currentBucket.regularHours += regHours
        currentBucket.overtimeHours += otHours
        currentBucket.totalWorkHours += totHours

        currentBucket.dailyLogs.push({
          date: formattedDate,
          checkIn: inPunch,
          checkOut: outPunch,
          exception: exceptionText,
          regularHours: regHours,
          overtimeHours: otHours,
          totalHours: totHours,
          status
        })
      }
    }
  }

  const unmappedCount = buckets.filter(b => b.isUnmapped).length
  const totalHoursProcessed = buckets.reduce((sum, b) => sum + b.totalWorkHours, 0)

  return {
    summary: {
      totalEmployeesFound: buckets.length,
      unmappedCount,
      totalHoursProcessed: Math.round(totalHoursProcessed * 100) / 100
    },
    buckets
  }
}

// ─────────────────────────────────────────────────────────────
// Map Unmapped Device ID to existing Employee
// ─────────────────────────────────────────────────────────────
export async function linkDeviceIdToEmployee(employeeId: string, deviceId: string): Promise<boolean> {
  dbRun('UPDATE employees SET wps_person_id = ? WHERE id = ?', [deviceId, employeeId])
  return true
}

// ─────────────────────────────────────────────────────────────
// Parse Excel / CSV file → headers + rows
// ─────────────────────────────────────────────────────────────
export async function parseAttendanceFile(filePath: string): Promise<{
  headers: string[]
  rows: RawAttendanceRow[]
  rowCount: number
}> {
  const ext = filePath.split('.').pop()?.toLowerCase()
  let headers: string[] = []
  let rows: RawAttendanceRow[] = []

  if (ext === 'csv') {
    const content = fs.readFileSync(filePath, 'utf-8')
    const result = Papa.parse(content, { header: true, skipEmptyLines: true })
    headers = result.meta.fields ?? []
    rows = result.data as RawAttendanceRow[]
  } else {
    const buf = fs.readFileSync(filePath)
    const wb = XLSX.read(buf, { type: 'buffer', cellDates: true })
    const ws = wb.Sheets[wb.SheetNames[0]]
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: false })
    headers = json.length > 0 ? Object.keys(json[0]) : []
    rows = json
  }

  return { headers, rows, rowCount: rows.length }
}

// ─────────────────────────────────────────────────────────────
// Create an import session record
// ─────────────────────────────────────────────────────────────
export async function createImportSession(data: {
  fileName: string; periodMonth: number; periodYear: number
  totalRows: number; columnMapping: ColumnMapping; importedBy?: string
}): Promise<string> {
  const id = uuidv4()
  const now = new Date().toISOString()
  dbRun(
    `INSERT INTO attendance_imports
     (id, file_name, period_month, period_year, total_rows, column_mapping, status, imported_by, imported_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [id, data.fileName, data.periodMonth, data.periodYear, data.totalRows,
     JSON.stringify(data.columnMapping), 'PROCESSING', data.importedBy ?? null, now]
  )
  return id
}

// ─────────────────────────────────────────────────────────────
// Process attendance rows
// ─────────────────────────────────────────────────────────────
export async function processAttendance(
  importId: string,
  rows: RawAttendanceRow[],
  mapping: ColumnMapping,
  periodMonth: number,
  periodYear: number
): Promise<{ processed: number; errors: number; errorLog: string[] }> {
  const holidays = dbAll<{ date: string }>(
    'SELECT date FROM public_holidays WHERE year = ?', [periodYear]
  )
  const holidaySet = new Set(holidays.map(h => h.date))

  const settings = dbGet<{
    weekend_days: string; late_grace_period_min: number
    ot_normal_multiplier: number; ot_holiday_multiplier: number
  }>('SELECT * FROM company_settings LIMIT 1')

  const weekendDays: number[] = JSON.parse(settings?.weekend_days ?? '["5","6"]').map(Number)
  const graceMin = settings?.late_grace_period_min ?? 15

  let processed = 0
  let errors = 0
  const errorLog: string[] = []

  for (const row of rows) {
    try {
      const empCode = String(row[mapping.employeeId] ?? '').trim()
      if (!empCode) { errors++; errorLog.push(`Row skipped: empty employee code`); continue }

      // Find employee by code
      const emp = dbGet<{ id: string }>(
        'SELECT id FROM employees WHERE employee_code = ? OR id = ?',
        [empCode, empCode]
      )
      if (!emp) { errors++; errorLog.push(`Employee not found: ${empCode}`); continue }

      const rawDate = String(row[mapping.date] ?? '').trim()
      let date: string
      try {
        const parsed = dayjs(rawDate)
        if (!parsed.isValid()) throw new Error('Invalid')
        date = parsed.format('YYYY-MM-DD')
      } catch {
        errors++; errorLog.push(`Invalid date for ${empCode}: ${rawDate}`); continue
      }

      // Skip if date is outside this period
      const d = dayjs(date)
      if (d.month() + 1 !== periodMonth || d.year() !== periodYear) continue

      const checkInRaw = String(row[mapping.checkIn] ?? '').trim()
      const checkOutRaw = String(row[mapping.checkOut] ?? '').trim()

      let workedHours = 0
      let lateMinutes = 0
      let otNormal = 0
      let otHoliday = 0

      const isWeekend = weekendDays.includes(d.day())
      const isHoliday = holidaySet.has(date)
      const isRestDay = isWeekend || isHoliday

      const shiftHours = mapping.shiftHours
        ? parseFloat(String(row[mapping.shiftHours] ?? '8')) || 8
        : 8

      if (checkInRaw && checkOutRaw) {
        const inTime = parseTime(checkInRaw, date)
        const outTime = parseTime(checkOutRaw, date)

        if (inTime && outTime && outTime.isAfter(inTime)) {
          workedHours = outTime.diff(inTime, 'minute') / 60

          // Late arrival (only on regular work days)
          if (!isRestDay) {
            const shiftStartHour = 8 // Default shift start 08:00
            const shiftStart = dayjs(date).hour(shiftStartHour).minute(0).second(0)
            const lateMins = inTime.diff(shiftStart, 'minute')
            lateMinutes = Math.max(0, lateMins - graceMin)
          }

          // OT calculation
          const otRaw = Math.max(0, workedHours - shiftHours)
          if (isRestDay || isHoliday) {
            otHoliday = otRaw > 0 ? workedHours : 0 // Full hours count as OT on rest days
          } else {
            otNormal = otRaw
          }
        }
      }

      const rawStatus = mapping.status ? String(row[mapping.status] ?? '').toUpperCase() : ''
      let status = 'PRESENT'
      if (rawStatus.includes('ABSENT') || rawStatus === 'A') status = 'ABSENT'
      else if (rawStatus.includes('LEAVE') || rawStatus === 'L') status = 'ANNUAL_LEAVE'
      else if (rawStatus.includes('SICK') || rawStatus === 'S') status = 'SICK_LEAVE'
      else if (rawStatus.includes('HOLIDAY') || rawStatus === 'H') status = 'HOLIDAY'
      else if (rawStatus.includes('OFF') || rawStatus === 'O') status = 'WEEKEND'

      // Upsert attendance record
      dbRun(`
        INSERT INTO attendance_records
          (id, employee_id, import_id, date, check_in, check_out, shift_hours,
           worked_hours, ot_hours_normal, ot_hours_holiday, late_minutes, status)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(employee_id, date) DO UPDATE SET
          check_in = excluded.check_in, check_out = excluded.check_out,
          shift_hours = excluded.shift_hours, worked_hours = excluded.worked_hours,
          ot_hours_normal = excluded.ot_hours_normal, ot_hours_holiday = excluded.ot_hours_holiday,
          late_minutes = excluded.late_minutes, status = excluded.status,
          import_id = excluded.import_id
      `, [
        uuidv4(), emp.id, importId, date,
        checkInRaw || null, checkOutRaw || null, shiftHours,
        Math.round(workedHours * 100) / 100, Math.round(otNormal * 100) / 100,
        Math.round(otHoliday * 100) / 100, lateMinutes, status
      ])

      processed++
    } catch (err) {
      errors++
      errorLog.push(`Error processing row: ${String(err)}`)
    }
  }

  // Update import session
  dbRun(
    `UPDATE attendance_imports SET processed_rows = ?, error_rows = ?, status = ? WHERE id = ?`,
    [processed, errors, errors === 0 ? 'COMPLETED' : 'COMPLETED_WITH_ERRORS', importId]
  )

  return { processed, errors, errorLog }
}

function parseTime(raw: string, date: string): dayjs.Dayjs | null {
  try {
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(raw)) {
      return dayjs(`${date} ${raw}`)
    }
    const d = dayjs(raw)
    if (d.isValid()) return d
    return null
  } catch {
    return null
  }
}

// ─────────────────────────────────────────────────────────────
// Manual Attendance Entry & Overrides
// Status options: PRESENT | ABSENT | HOLIDAY | SICK_LEAVE | REPLACEMENT | ANNUAL_LEAVE | WEEKEND
// ─────────────────────────────────────────────────────────────
export async function saveManualAttendanceRecord(data: {
  employeeId: string
  date: string
  status: 'PRESENT' | 'ABSENT' | 'HOLIDAY' | 'SICK_LEAVE' | 'REPLACEMENT' | 'ANNUAL_LEAVE' | 'WEEKEND'
  checkIn?: string
  checkOut?: string
  shiftHours?: number
  workedHours?: number
  otHoursNormal?: number
  otHoursHoliday?: number
  lateMinutes?: number
  notes?: string
}): Promise<boolean> {
  const id = uuidv4()
  const shiftHours = data.shiftHours ?? 8
  const defaultWorked = (data.status === 'PRESENT' || data.status === 'REPLACEMENT') ? shiftHours : 0
  const worked = data.workedHours !== undefined ? data.workedHours : defaultWorked

  dbRun(`
    INSERT INTO attendance_records
      (id, employee_id, date, check_in, check_out, shift_hours,
       worked_hours, ot_hours_normal, ot_hours_holiday, late_minutes, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(employee_id, date) DO UPDATE SET
      check_in = excluded.check_in,
      check_out = excluded.check_out,
      shift_hours = excluded.shift_hours,
      worked_hours = excluded.worked_hours,
      ot_hours_normal = excluded.ot_hours_normal,
      ot_hours_holiday = excluded.ot_hours_holiday,
      late_minutes = excluded.late_minutes,
      status = excluded.status,
      notes = excluded.notes
  `, [
    id,
    data.employeeId,
    data.date,
    data.checkIn || null,
    data.checkOut || null,
    shiftHours,
    Math.round((worked || 0) * 100) / 100,
    Math.round((data.otHoursNormal || 0) * 100) / 100,
    Math.round((data.otHoursHoliday || 0) * 100) / 100,
    data.lateMinutes || 0,
    data.status,
    data.notes || null
  ])
  return true
}

// ─────────────────────────────────────────────────────────────
// Get detailed monthly attendance records for timesheet grid
// ─────────────────────────────────────────────────────────────
export async function getAttendanceRecordsForMonth(month: number, year: number, companyId?: string) {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const endDate = dayjs(startDate).endOf('month').format('YYYY-MM-DD')

  const compFilter = companyId && companyId !== 'ALL' ? 'AND e.company_id = ?' : ''
  const params = companyId && companyId !== 'ALL' ? [startDate, endDate, companyId] : [startDate, endDate]

  return dbAll(`
    SELECT
      ar.id, ar.employee_id, ar.date, ar.check_in, ar.check_out,
      ar.shift_hours, ar.worked_hours, ar.ot_hours_normal, ar.ot_hours_holiday,
      ar.late_minutes, ar.status, ar.notes,
      e.employee_code, e.full_name, e.designation
    FROM attendance_records ar
    JOIN employees e ON e.id = ar.employee_id
    WHERE ar.date >= ? AND ar.date <= ? ${compFilter}
    ORDER BY ar.date DESC, e.full_name ASC
  `, params)
}

// ─────────────────────────────────────────────────────────────
// Save Direct Monthly Summary Counts per Employee
// ─────────────────────────────────────────────────────────────
export async function saveMonthlySummaryCount(data: {
  employeeId: string
  month: number
  year: number
  presentDays: number
  absentDays: number
  sickDays: number
  vacationDays: number
  holidayDays: number
  replacementDays: number
  weekoffDays: number
  totalOtNormal: number
  totalOtHoliday: number
  totalLateMinutes: number
  notes?: string
}): Promise<boolean> {
  const id = uuidv4()
  dbRun(`
    INSERT INTO monthly_attendance_summary (
      id, employee_id, month, year, present_days, absent_days, sick_days,
      vacation_days, holiday_days, replacement_days, weekoff_days,
      total_ot_normal, total_ot_holiday, total_late_minutes, notes, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(employee_id, month, year) DO UPDATE SET
      present_days = excluded.present_days,
      absent_days = excluded.absent_days,
      sick_days = excluded.sick_days,
      vacation_days = excluded.vacation_days,
      holiday_days = excluded.holiday_days,
      replacement_days = excluded.replacement_days,
      weekoff_days = excluded.weekoff_days,
      total_ot_normal = excluded.total_ot_normal,
      total_ot_holiday = excluded.total_ot_holiday,
      total_late_minutes = excluded.total_late_minutes,
      notes = excluded.notes,
      updated_at = datetime('now')
  `, [
    id, data.employeeId, data.month, data.year,
    data.presentDays, data.absentDays, data.sickDays,
    data.vacationDays, data.holidayDays, data.replacementDays, data.weekoffDays,
    data.totalOtNormal, data.totalOtHoliday, data.totalLateMinutes,
    data.notes || null
  ])
  return true
}

// ─────────────────────────────────────────────────────────────
// Generate Pre-Filled Monthly Summary Excel Template
// ─────────────────────────────────────────────────────────────
export async function generateMonthlySummaryTemplate(month: number, year: number, companyId?: string): Promise<string> {
  const compFilter = companyId && companyId !== 'ALL' ? 'WHERE company_id = ?' : ''
  const params = companyId && companyId !== 'ALL' ? [companyId] : []
  const emps = dbAll<{ employee_code: string; full_name: string; designation: string }>(
    `SELECT employee_code, full_name, designation FROM employees ${compFilter} ORDER BY full_name`,
    params
  )

  const templateRows = emps.map(e => ({
    'Employee Code': e.employee_code,
    'Employee Name': e.full_name,
    'Designation': e.designation,
    'Present Days': 26,
    'Absent Days': 0,
    'Sick Days': 0,
    'Vacation Days': 0,
    'Public Holiday Days': 0,
    'Replacement Days': 0,
    'Weekoff Days': 4,
    'Normal OT Hours': 0,
    'Holiday OT Hours': 0,
    'Late Minutes': 0,
    'Notes': ''
  }))

  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.json_to_sheet(templateRows)

  // Set column widths
  ws['!cols'] = [
    { wch: 15 }, { wch: 25 }, { wch: 20 },
    { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 14 },
    { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 30 }
  ]

  XLSX.utils.book_append_sheet(wb, ws, `Attendance_${month}_${year}`)

  const monthName = dayjs(`${year}-${String(month).padStart(2, '0')}-01`).format('MMMM_YYYY')
  const fileName = `AMC_Monthly_Attendance_Template_${monthName}.xlsx`
  const downloadsDir = app.getPath('downloads')
  const savePath = path.join(downloadsDir, fileName)

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  fs.writeFileSync(savePath, buf)
  try {
    shell.showItemInFolder(savePath)
  } catch {}
  return savePath
}

// ─────────────────────────────────────────────────────────────
// Import Monthly Summary Excel / CSV File
// ─────────────────────────────────────────────────────────────
export async function importMonthlySummaryExcel(filePath: string, month: number, year: number): Promise<{
  importedCount: number
  errors: number
  errorLog: string[]
}> {
  const ext = filePath.split('.').pop()?.toLowerCase()
  let rawRows: Record<string, unknown>[] = []

  if (ext === 'csv') {
    const content = fs.readFileSync(filePath, 'utf-8')
    const result = Papa.parse<Record<string, unknown>>(content, { header: true, skipEmptyLines: true })
    rawRows = result.data
  } else {
    const buf = fs.readFileSync(filePath)
    const wb = XLSX.read(buf, { type: 'buffer' })
    const ws = wb.Sheets[wb.SheetNames[0]]
    rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws)
  }

  const dbEmps = dbAll<{ id: string; employee_code: string; full_name: string }>('SELECT id, employee_code, full_name FROM employees')
  const empByCode = new Map<string, string>()
  const empByName = new Map<string, string>()

  dbEmps.forEach(e => {
    empByCode.set(e.employee_code.trim().toUpperCase(), e.id)
    empByName.set(e.full_name.trim().toLowerCase(), e.id)
  })

  let importedCount = 0
  let errors = 0
  const errorLog: string[] = []

  for (const row of rawRows) {
    const empCode = String(row['Employee Code'] ?? row['employee_code'] ?? row['Code'] ?? '').trim().toUpperCase()
    const empName = String(row['Employee Name'] ?? row['full_name'] ?? row['Name'] ?? '').trim().toLowerCase()

    let empId = empByCode.get(empCode)
    if (!empId) {
      empId = empByName.get(empName)
    }

    if (!empId) {
      errors++
      errorLog.push(`Skipped row: Staff not found for Code '${empCode}' / Name '${empName}'`)
      continue
    }

    const presentDays = parseFloat(String(row['Present Days'] ?? row['present_days'] ?? 0)) || 0
    const absentDays = parseFloat(String(row['Absent Days'] ?? row['absent_days'] ?? 0)) || 0
    const sickDays = parseFloat(String(row['Sick Days'] ?? row['sick_days'] ?? 0)) || 0
    const vacationDays = parseFloat(String(row['Vacation Days'] ?? row['vacation_days'] ?? row['Annual Days'] ?? 0)) || 0
    const holidayDays = parseFloat(String(row['Public Holiday Days'] ?? row['holiday_days'] ?? row['PH Days'] ?? 0)) || 0
    const replacementDays = parseFloat(String(row['Replacement Days'] ?? row['replacement_days'] ?? 0)) || 0
    const weekoffDays = parseFloat(String(row['Weekoff Days'] ?? row['weekoff_days'] ?? row['Weekend Days'] ?? 0)) || 0
    const otNormal = parseFloat(String(row['Normal OT Hours'] ?? row['ot_normal'] ?? 0)) || 0
    const otHoliday = parseFloat(String(row['Holiday OT Hours'] ?? row['ot_holiday'] ?? 0)) || 0
    const lateMins = parseInt(String(row['Late Minutes'] ?? row['late_minutes'] ?? 0), 10) || 0
    const notes = String(row['Notes'] ?? row['notes'] ?? '').trim()

    await saveMonthlySummaryCount({
      employeeId: empId,
      month,
      year,
      presentDays,
      absentDays,
      sickDays,
      vacationDays,
      holidayDays,
      replacementDays,
      weekoffDays,
      totalOtNormal: otNormal,
      totalOtHoliday: otHoliday,
      totalLateMinutes: lateMins,
      notes
    })

    importedCount++
  }

  return { importedCount, errors, errorLog }
}

// ─────────────────────────────────────────────────────────────
// Monthly summary per employee (supports direct monthly counts + biometric fallback)
// ─────────────────────────────────────────────────────────────
export async function getMonthlyAttendanceSummary(month: number, year: number, companyId?: string) {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const endDate = dayjs(startDate).endOf('month').format('YYYY-MM-DD')

  const compFilter = companyId && companyId !== 'ALL' ? 'AND e.company_id = ?' : ''
  const params = companyId && companyId !== 'ALL'
    ? [month, year, startDate, endDate, companyId]
    : [month, year, startDate, endDate]

  return dbAll(`
    SELECT
      e.id as employee_id, e.employee_code, e.full_name, e.designation,
      COALESCE(ms.present_days, COUNT(CASE WHEN ar.status IN ('PRESENT', 'REPLACEMENT') THEN 1 END)) as present_days,
      COALESCE(ms.absent_days, COUNT(CASE WHEN ar.status = 'ABSENT' THEN 1 END)) as absent_days,
      COALESCE(ms.sick_days, COUNT(CASE WHEN ar.status = 'SICK_LEAVE' THEN 1 END)) as sick_days,
      COALESCE(ms.vacation_days, COUNT(CASE WHEN ar.status = 'ANNUAL_LEAVE' THEN 1 END)) as vacation_days,
      COALESCE(ms.holiday_days, COUNT(CASE WHEN ar.status = 'HOLIDAY' THEN 1 END)) as holiday_days,
      COALESCE(ms.replacement_days, COUNT(CASE WHEN ar.status = 'REPLACEMENT' THEN 1 END)) as replacement_days,
      COALESCE(ms.weekoff_days, COUNT(CASE WHEN ar.status = 'WEEKEND' THEN 1 END)) as weekoff_days,
      COALESCE(ms.total_ot_normal, SUM(COALESCE(ar.ot_hours_normal, 0))) as total_ot_normal,
      COALESCE(ms.total_ot_holiday, SUM(COALESCE(ar.ot_hours_holiday, 0))) as total_ot_holiday,
      COALESCE(ms.total_late_minutes, SUM(COALESCE(ar.late_minutes, 0))) as total_late_minutes,
      ms.notes,
      CASE WHEN ms.id IS NOT NULL THEN 1 ELSE 0 END as is_manual_summary
    FROM employees e
    LEFT JOIN monthly_attendance_summary ms ON ms.employee_id = e.id AND ms.month = ? AND ms.year = ?
    LEFT JOIN attendance_records ar ON ar.employee_id = e.id AND ar.date >= ? AND ar.date <= ?
    WHERE e.employment_status IN ('ACTIVE','PROBATION','ON_LEAVE') ${compFilter}
    GROUP BY e.id, e.employee_code, e.full_name
    ORDER BY e.full_name
  `, params)
}

// ─────────────────────────────────────────────────────────────
// List import sessions
// ─────────────────────────────────────────────────────────────
export async function listImportSessions() {
  return dbAll(
    `SELECT * FROM attendance_imports ORDER BY imported_at DESC LIMIT 50`
  )
}


