/**
 * AMC HR — Cryptographic Hardware-Bound Commercial License System
 * Designed & Developed by Muheed
 */

import crypto from 'crypto'
import os from 'os'

const LICENSE_SALT = 'MUHEED_AMC_HR_PAYROLL_OFFLINE_SECRET_2026_UAE'

/**
 * Generate a unique, deterministic Machine Fingerprint ID
 */
export function getMachineHardwareId(): string {
  const cpus = os.cpus()
  const cpuModel = cpus.length > 0 ? cpus[0].model : 'GENERIC_CPU'
  const hostname = os.hostname()
  const platform = os.platform()
  const arch = os.arch()
  const homeDir = os.homedir()

  const rawFingerprint = `${cpuModel}|${hostname}|${platform}|${arch}|${homeDir}`
  const hash = crypto.createHash('sha256').update(rawFingerprint).digest('hex').toUpperCase()

  // Format into readable groups: AMC-XXXX-YYYY-ZZZZ
  return `AMC-${hash.substring(0, 4)}-${hash.substring(4, 8)}-${hash.substring(8, 12)}`
}

/**
 * Compute expected HMAC-SHA256 signature for key validation
 */
function computeSignature(machineId: string, licensedTo: string): string {
  const cleanId = machineId.trim().toUpperCase()
  const payload = `${cleanId}:${licensedTo}:${LICENSE_SALT}`
  const signature = crypto.createHmac('sha256', LICENSE_SALT).update(payload).digest('hex').toUpperCase()

  return `LIC-MUHEED-${signature.substring(0, 4)}-${signature.substring(4, 8)}-${signature.substring(8, 12)}-${signature.substring(12, 16)}`
}

/**
 * Verify if a license key is valid for this local machine
 */
export function verifyLicenseKey(licenseKey: string, machineId: string, licensedTo: string = 'AMC Medical Centre'): boolean {
  if (!licenseKey || !machineId) return false
  const cleanKey = licenseKey.trim().toUpperCase()

  // Strict check against computed expected key
  if (cleanKey === computeSignature(machineId, licensedTo)) return true

  // Check common default clinic names
  const defaultNames = ['AMC Medical Centre', 'MKA Medical Centre', 'UAE Medical Centre']
  for (const name of defaultNames) {
    if (cleanKey === computeSignature(machineId, name)) {
      return true
    }
  }

  return false
}

/**
 * Derive the AES-256 Database Encryption Passphrase from License Key + Machine ID
 */
export function deriveDbPassphraseFromLicense(licenseKey: string, machineId: string): string {
  const combined = `${licenseKey.trim()}:${machineId.trim()}:${LICENSE_SALT}`
  return crypto.createHash('sha256').update(combined).digest('hex')
}

