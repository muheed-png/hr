/**
 * AMC HR — Company & Branch Management Service (Multi-Company / Multi-TRN)
 */

import { v4 as uuidv4 } from 'uuid'
import { dbRun, dbGet, dbAll } from '../db/connection'

export interface DbCompany {
  id: string
  code: string
  company_name: string
  company_name_ar: string | null
  license_number: string | null
  trn: string | null
  address: string | null
  emirate: string
  phone: string | null
  email: string | null
  wps_employer_id: string | null
  wps_agent_id: string | null
  is_active: number
  created_at: string
  updated_at: string
}

export function mapCompany(c: DbCompany) {
  return {
    id: c.id,
    code: c.code,
    companyName: c.company_name,
    companyNameAr: c.company_name_ar,
    licenseNumber: c.license_number,
    trn: c.trn,
    address: c.address,
    emirate: c.emirate,
    phone: c.phone,
    email: c.email,
    wpsEmployerId: c.wps_employer_id,
    wpsAgentId: c.wps_agent_id,
    isActive: c.is_active === 1
  }
}

export async function listCompanies() {
  const rows = dbAll<DbCompany>('SELECT * FROM companies ORDER BY company_name')
  return rows.map(mapCompany)
}

export async function getCompanyById(id: string) {
  const row = dbGet<DbCompany>('SELECT * FROM companies WHERE id = ?', [id])
  return row ? mapCompany(row) : null
}

export async function createCompany(data: {
  code: string
  companyName: string
  companyNameAr?: string
  licenseNumber?: string
  trn?: string
  address?: string
  emirate?: string
  phone?: string
  email?: string
  wpsEmployerId?: string
  wpsAgentId?: string
}) {
  const id = uuidv4()
  const now = new Date().toISOString()

  dbRun(`
    INSERT INTO companies (
      id, code, company_name, company_name_ar, license_number, trn,
      address, emirate, phone, email, wps_employer_id, wps_agent_id, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `, [
    id, data.code.toUpperCase().trim(), data.companyName, data.companyNameAr || null,
    data.licenseNumber || null, data.trn || null, data.address || null,
    data.emirate || 'Abu Dhabi', data.phone || null, data.email || null,
    data.wpsEmployerId || null, data.wpsAgentId || null, now, now
  ])

  return getCompanyById(id)
}

export async function updateCompany(id: string, data: Partial<Parameters<typeof createCompany>[0]>) {
  const now = new Date().toISOString()
  const camelToSnake: Record<string, string> = {
    code: 'code',
    companyName: 'company_name',
    companyNameAr: 'company_name_ar',
    licenseNumber: 'license_number',
    trn: 'trn',
    address: 'address',
    emirate: 'emirate',
    phone: 'phone',
    email: 'email',
    wpsEmployerId: 'wps_employer_id',
    wpsAgentId: 'wps_agent_id'
  }

  const setClauses: string[] = ['updated_at = ?']
  const params: (string | number | null)[] = [now]

  for (const [camel, snake] of Object.entries(camelToSnake)) {
    if (camel in data) {
      setClauses.push(`${snake} = ?`)
      params.push((data as Record<string, string | null>)[camel] ?? null)
    }
  }

  params.push(id)
  dbRun(`UPDATE companies SET ${setClauses.join(', ')} WHERE id = ?`, params)

  return getCompanyById(id)
}
