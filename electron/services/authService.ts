/**
 * AMC HR — Auth Service
 * Uses bcryptjs (pure JS, no native compilation) + JWT for session management.
 * Password hashing: bcrypt with cost factor 12 (~300ms on modern hardware).
 */

import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { v4 as uuidv4 } from 'uuid'
import crypto from 'crypto'
import { dbRun, dbGet, dbAll, initDatabase } from '../db/connection'

// ─────────────────────────────────────────────────────────────
// Machine-specific JWT secret
// ─────────────────────────────────────────────────────────────
function getMachineKey(): string {
  const machineId = process.env.COMPUTERNAME || process.env.HOSTNAME || 'amc-hr-local'
  return crypto.createHash('sha256').update(`amc-hr-jwt-${machineId}`).digest('hex')
}

const JWT_SECRET = getMachineKey()
const SESSION_DURATION = '8h'
const BCRYPT_ROUNDS = 12

export interface SessionPayload {
  userId: string
  username: string
  fullName: string
  role: 'ADMIN' | 'HR_MANAGER' | 'ACCOUNTANT'
  iat: number
  exp: number
}

interface DbUser {
  id: string
  username: string
  full_name: string
  password_hash: string
  role: string
  is_active: number
  last_login: string | null
  failed_attempts: number
  locked_until: string | null
  created_at: string
  updated_at: string
}

function mapUser(row: DbUser) {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role as 'ADMIN' | 'HR_MANAGER' | 'ACCOUNTANT',
    isActive: row.is_active === 1,
    lastLogin: row.last_login,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

// ─────────────────────────────────────────────────────────────
// Password hashing
// ─────────────────────────────────────────────────────────────
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash)
  } catch {
    return false
  }
}

// ─────────────────────────────────────────────────────────────
// JWT session
// ─────────────────────────────────────────────────────────────
export function createSession(user: ReturnType<typeof mapUser>): string {
  const payload: Omit<SessionPayload, 'iat' | 'exp'> = {
    userId: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role
  }
  return jwt.sign(payload, JWT_SECRET, { expiresIn: SESSION_DURATION })
}

export function verifySession(token: string): SessionPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as SessionPayload
  } catch {
    return null
  }
}

// ─────────────────────────────────────────────────────────────
// Login
// ─────────────────────────────────────────────────────────────
export async function login(
  username: string,
  password: string
): Promise<{ token: string; user: ReturnType<typeof mapUser> } | null> {
  const row = dbGet<DbUser>('SELECT * FROM system_users WHERE username = ? LIMIT 1', [username])
  if (!row || !row.is_active) return null

  const valid = await verifyPassword(row.password_hash, password)
  if (!valid) return null

  const now = new Date().toISOString()
  dbRun('UPDATE system_users SET last_login = ?, updated_at = ? WHERE id = ?', [now, now, row.id])

  const user = mapUser(row)
  const token = createSession(user)
  return { token, user }
}

// ─────────────────────────────────────────────────────────────
// Create user
// ─────────────────────────────────────────────────────────────
export async function createUser(data: {
  username: string
  fullName: string
  password: string
  role: 'ADMIN' | 'HR_MANAGER' | 'ACCOUNTANT'
}): Promise<ReturnType<typeof mapUser>> {
  const passwordHash = await hashPassword(data.password)
  const id = uuidv4()
  const now = new Date().toISOString()

  dbRun(
    `INSERT INTO system_users (id, username, full_name, password_hash, role, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    [id, data.username, data.fullName, passwordHash, data.role, now, now]
  )

  const created = dbGet<DbUser>('SELECT * FROM system_users WHERE id = ? LIMIT 1', [id])!
  return mapUser(created)
}

// ─────────────────────────────────────────────────────────────
// Change password (user self-service)
// ─────────────────────────────────────────────────────────────
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<boolean> {
  const row = dbGet<DbUser>('SELECT * FROM system_users WHERE id = ? LIMIT 1', [userId])
  if (!row) return false

  const valid = await verifyPassword(row.password_hash, currentPassword)
  if (!valid) return false

  const newHash = await hashPassword(newPassword)
  const now = new Date().toISOString()
  dbRun('UPDATE system_users SET password_hash = ?, updated_at = ? WHERE id = ?', [newHash, now, userId])
  return true
}

// ─────────────────────────────────────────────────────────────
// Admin Reset Password for any user
// ─────────────────────────────────────────────────────────────
export async function adminResetPassword(targetUserId: string, newPassword: string): Promise<boolean> {
  const row = dbGet<DbUser>('SELECT * FROM system_users WHERE id = ? LIMIT 1', [targetUserId])
  if (!row) return false

  const newHash = await hashPassword(newPassword)
  const now = new Date().toISOString()
  dbRun('UPDATE system_users SET password_hash = ?, updated_at = ? WHERE id = ?', [newHash, now, targetUserId])
  return true
}

// ─────────────────────────────────────────────────────────────
// Emergency Reset Password using Database Passphrase
// Proves physical ownership of the encrypted database file
// ─────────────────────────────────────────────────────────────
export async function resetPasswordWithDbPassphrase(data: {
  dbPassphrase: string
  username: string
  newPassword: string
}): Promise<boolean> {
  // 1. Verify/Unlock database using passphrase
  await initDatabase(data.dbPassphrase)

  // 2. Find target user by username
  const row = dbGet<DbUser>('SELECT * FROM system_users WHERE username = ? LIMIT 1', [data.username])
  if (!row) {
    throw new Error(`User '${data.username}' does not exist in the database.`)
  }

  // 3. Hash new password & update
  const newHash = await hashPassword(data.newPassword)
  const now = new Date().toISOString()
  dbRun('UPDATE system_users SET password_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?', [newHash, now, row.id])

  return true
}

// ─────────────────────────────────────────────────────────────
// List users
// ─────────────────────────────────────────────────────────────
export async function listUsers(): Promise<ReturnType<typeof mapUser>[]> {
  const rows = dbAll<DbUser>('SELECT * FROM system_users ORDER BY created_at')
  return rows.map(mapUser)
}

// ─────────────────────────────────────────────────────────────
// Toggle active
// ─────────────────────────────────────────────────────────────
export async function setUserActive(userId: string, isActive: boolean): Promise<void> {
  const now = new Date().toISOString()
  dbRun('UPDATE system_users SET is_active = ?, updated_at = ? WHERE id = ?', [isActive ? 1 : 0, now, userId])
}

// ─────────────────────────────────────────────────────────────
// First-run detection
// ─────────────────────────────────────────────────────────────
export async function hasAnyUser(): Promise<boolean> {
  const row = dbGet('SELECT id FROM system_users LIMIT 1')
  return !!row
}

// ─────────────────────────────────────────────────────────────
// RBAC
// ─────────────────────────────────────────────────────────────
type Permission =
  | 'manage_users' | 'manage_employees' | 'view_employees'
  | 'manage_attendance' | 'view_attendance'
  | 'run_payroll' | 'finalize_payroll' | 'view_payroll' | 'export_wps'
  | 'manage_leave' | 'view_leave'
  | 'manage_settings' | 'manage_backup'

const PERMISSIONS: Record<string, Permission[]> = {
  ADMIN: [
    'manage_users', 'manage_employees', 'view_employees',
    'manage_attendance', 'view_attendance',
    'run_payroll', 'finalize_payroll', 'view_payroll', 'export_wps',
    'manage_leave', 'view_leave',
    'manage_settings', 'manage_backup'
  ],
  HR_MANAGER: [
    'manage_employees', 'view_employees',
    'manage_attendance', 'view_attendance',
    'view_payroll', 'manage_leave', 'view_leave'
  ],
  ACCOUNTANT: [
    'view_employees', 'view_attendance',
    'run_payroll', 'finalize_payroll', 'view_payroll', 'export_wps',
    'view_leave'
  ]
}

export function hasPermission(role: string, permission: Permission): boolean {
  return PERMISSIONS[role]?.includes(permission) ?? false
}
