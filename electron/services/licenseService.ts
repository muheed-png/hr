/**
 * AMC HR — Commercial License & Copyright Service
 * Designed & Developed by Muheed
 */

import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import { getMachineHardwareId, verifyLicenseKey, deriveDbPassphraseFromLicense } from '../utils/license'
import { initDatabase, isDatabaseInitialized } from '../db/connection'

const LICENSE_FILE_NAME = 'amc_license.json'

function getLicenseFilePath(): string {
  const userData = app.getPath('userData')
  return path.join(userData, LICENSE_FILE_NAME)
}

export interface LicenseInfo {
  machineId: string
  isLicensed: boolean
  licenseKey: string | null
  maskedLicenseKey: string
  licensedTo: string
  issuedYear: number
  copyrightNotice: string
  developerCredits: string
  activationDate: string | null
}

export function maskLicenseKey(key: string | null): string {
  if (!key) return 'Unregistered'
  const parts = key.split('-')
  if (parts.length >= 4) {
    return `${parts[0]}-${parts[1]}-••••-••••-${parts[parts.length - 1]}`
  }
  if (key.length > 8) {
    return key.substring(0, 4) + '••••••••' + key.substring(key.length - 4)
  }
  return '••••••••••••••••'
}

export function getLicenseDetails(): LicenseInfo {
  const machineId = getMachineHardwareId()
  const licenseFile = getLicenseFilePath()

  let isLicensed = false
  let licenseKey: string | null = null
  let licensedTo = 'Unregistered Clinic'
  let activationDate: string | null = null

  if (fs.existsSync(licenseFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(licenseFile, 'utf-8'))
      if (data && data.licenseKey) {
        if (verifyLicenseKey(data.licenseKey, machineId, data.licensedTo)) {
          isLicensed = true
          licenseKey = data.licenseKey
          licensedTo = data.licensedTo || 'MKA Medical Centre'
          activationDate = data.activationDate || null
        }
      }
    } catch {
      isLicensed = false
    }
  }

  return {
    machineId,
    isLicensed,
    licenseKey,
    maskedLicenseKey: maskLicenseKey(licenseKey),
    licensedTo,
    issuedYear: 2026,
    copyrightNotice: '© 2026 MKA MedHR System. All Rights Reserved.',
    developerCredits: 'Designed & Developed by Muheed',
    activationDate
  }
}

export async function activateLicenseKey(licenseKey: string, licensedTo: string = 'AMC Medical Centre'): Promise<{
  success: boolean
  error?: string
  dbPassphrase?: string
}> {
  const machineId = getMachineHardwareId()
  const cleanKey = licenseKey.trim().toUpperCase()

  const isValid = verifyLicenseKey(cleanKey, machineId, licensedTo)
  if (!isValid) {
    return {
      success: false,
      error: `Invalid License Key for Hardware ID: ${machineId}. Please contact Muheed for an activation key.`
    }
  }

  // Derive DB Encryption Key from License Key + Machine Fingerprint
  const dbPassphrase = deriveDbPassphraseFromLicense(cleanKey, machineId)

  // Save persistent license registration
  const licenseData = {
    licenseKey: cleanKey,
    machineId,
    licensedTo,
    activationDate: new Date().toISOString()
  }

  fs.writeFileSync(getLicenseFilePath(), JSON.stringify(licenseData, null, 2), 'utf-8')

  // Initialize DB if not active
  if (!isDatabaseInitialized()) {
    await initDatabase(dbPassphrase)
  }

  return {
    success: true,
    dbPassphrase
  }
}

