/**
 * AMC HR — Leave Service (sql.js version)
 */

import { v4 as uuidv4 } from 'uuid'
import { dbRun, dbGet, dbAll } from '../db/connection'
import { calculateLeaveAccrual } from '../utils/uaeLaw'
import dayjs from 'dayjs'

interface DbEmp {
  id: string
  date_of_joining: string
  employment_status: string
}

interface DbLeaveReq {
  id: string
  employee_id: string
  leave_type: string
  start_date: string
  end_date: string
  total_days: number
  status: string
  reason: string | null
  approved_by: string | null
  approved_at: string | null
  rejected_by: string | null
  rejected_at: string | null
  created_at: string
}

interface DbLeaveBal {
  id: string
  employee_id: string
  year: number
  opening_balance: number
  accrued: number
  taken: number
  encashed: number
  closing_balance: number
}

export async function submitLeaveRequest(data: {
  employeeId: string
  leaveType: 'ANNUAL' | 'SICK' | 'EMERGENCY' | 'MATERNITY' | 'PATERNITY' | 'UNPAID' | 'COMPENSATORY'
  startDate: string
  endDate: string
  reason?: string
}): Promise<string> {
  const start = dayjs(data.startDate)
  const end = dayjs(data.endDate)
  let totalDays = 0
  let curr = start
  while (curr.isBefore(end) || curr.isSame(end, 'day')) {
    totalDays++
    curr = curr.add(1, 'day')
  }

  const id = uuidv4()
  const now = new Date().toISOString()

  dbRun(`
    INSERT INTO leave_requests (id, employee_id, leave_type, start_date, end_date, total_days, status, reason, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
  `, [id, data.employeeId, data.leaveType, data.startDate, data.endDate, totalDays, data.reason || null, now])

  return id
}

export async function approveLeave(leaveId: string, userId: string): Promise<boolean> {
  const req = dbGet<DbLeaveReq>('SELECT * FROM leave_requests WHERE id = ?', [leaveId])
  if (!req || req.status !== 'PENDING') return false

  const now = new Date().toISOString()
  const year = dayjs(req.start_date).year()

  dbRun(`
    UPDATE leave_requests
    SET status = 'APPROVED', approved_by = ?, approved_at = ?
    WHERE id = ?
  `, [userId, now, leaveId])

  if (req.leave_type === 'ANNUAL') {
    const bal = dbGet<DbLeaveBal>('SELECT * FROM leave_balances WHERE employee_id = ? AND year = ?', [req.employee_id, year])

    if (bal) {
      const newTaken = bal.taken + req.total_days
      const newClosing = bal.accrued - newTaken - bal.encashed
      dbRun(`UPDATE leave_balances SET taken = ?, closing_balance = ? WHERE id = ?`, [newTaken, newClosing, bal.id])
    } else {
      const emp = dbGet<DbEmp>('SELECT date_of_joining FROM employees WHERE id = ?', [req.employee_id])
      const accrued = emp ? calculateLeaveAccrual(emp.date_of_joining, `${year}-12-31`).accruedDays : 30
      const closing = accrued - req.total_days
      dbRun(`
        INSERT INTO leave_balances (id, employee_id, year, opening_balance, accrued, taken, encashed, closing_balance)
        VALUES (?, ?, ?, 0, ?, ?, 0, ?)
      `, [uuidv4(), req.employee_id, year, accrued, req.total_days, closing])
    }
  }

  return true
}

export async function rejectLeave(leaveId: string, userId: string): Promise<boolean> {
  const req = dbGet<DbLeaveReq>('SELECT * FROM leave_requests WHERE id = ?', [leaveId])
  if (!req || req.status !== 'PENDING') return false

  const now = new Date().toISOString()
  dbRun(`
    UPDATE leave_requests
    SET status = 'REJECTED', rejected_by = ?, rejected_at = ?
    WHERE id = ?
  `, [userId, now, leaveId])

  return true
}

export async function listLeaveRequests(opts: {
  employeeId?: string
  status?: string
} = {}): Promise<DbLeaveReq[]> {
  const conditions: string[] = []
  const params: string[] = []

  if (opts.employeeId) {
    conditions.push('employee_id = ?')
    params.push(opts.employeeId)
  }
  if (opts.status) {
    conditions.push('status = ?')
    params.push(opts.status)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  return dbAll<DbLeaveReq>(`SELECT * FROM leave_requests ${where} ORDER BY created_at DESC`, params)
}

export async function getLeaveBalance(employeeId: string, year: number): Promise<DbLeaveBal> {
  const existing = dbGet<DbLeaveBal>('SELECT * FROM leave_balances WHERE employee_id = ? AND year = ?', [employeeId, year])
  if (existing) return existing

  const emp = dbGet<DbEmp>('SELECT date_of_joining FROM employees WHERE id = ?', [employeeId])

  if (!emp) {
    return {
      id: '',
      employee_id: employeeId,
      year,
      opening_balance: 0,
      accrued: 0,
      taken: 0,
      encashed: 0,
      closing_balance: 0
    }
  }

  const asOf = `${year}-12-31`
  const accrualResult = calculateLeaveAccrual(emp.date_of_joining, asOf)

  const approvedLeaves = dbAll<{ total_days: number }>(
    `SELECT total_days FROM leave_requests
     WHERE employee_id = ? AND leave_type = 'ANNUAL' AND status = 'APPROVED'
       AND start_date >= ? AND end_date <= ?`,
    [employeeId, `${year}-01-01`, `${year}-12-31`]
  )

  const totalTaken = approvedLeaves.reduce((sum, l) => sum + l.total_days, 0)
  const closingBalance = accrualResult.accruedDays - totalTaken

  const id = uuidv4()
  dbRun(`
    INSERT INTO leave_balances (id, employee_id, year, opening_balance, accrued, taken, encashed, closing_balance)
    VALUES (?, ?, ?, 0, ?, ?, 0, ?)
    ON CONFLICT(employee_id, year) DO UPDATE SET accrued = excluded.accrued, closing_balance = excluded.closing_balance
  `, [id, employeeId, year, accrualResult.accruedDays, totalTaken, closingBalance])

  return {
    id,
    employee_id: employeeId,
    year,
    opening_balance: 0,
    accrued: accrualResult.accruedDays,
    taken: totalTaken,
    encashed: 0,
    closing_balance: closingBalance
  }
}

export async function getAllLeaveBalances(year?: number) {
  const targetYear = (year && !isNaN(year)) ? year : dayjs().year()
  const emps = dbAll<DbEmp>('SELECT id FROM employees WHERE employment_status IN (\'ACTIVE\', \'PROBATION\', \'ON_LEAVE\')')
  const results = []
  for (const emp of emps) {
    const bal = await getLeaveBalance(emp.id, targetYear)
    results.push(bal)
  }
  return results
}
