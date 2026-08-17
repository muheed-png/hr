import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import { app } from 'electron'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
const TAG_LENGTH = 16
const SALT_LENGTH = 32
const KEY_LENGTH = 32
const ITERATIONS = 100000

function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(passphrase, salt, ITERATIONS, KEY_LENGTH, 'sha256')
}

// ─────────────────────────────────────────────────────────────
// Create encrypted backup of the entire userData directory
// ─────────────────────────────────────────────────────────────
export async function createBackup(
  passphrase: string,
  outputPath: string
): Promise<{ filePath: string; fileSizeBytes: number }> {
  const userDataPath = app.getPath('userData')
  const dbPath = path.join(userDataPath, 'database', 'amc_hr.db')

  if (!fs.existsSync(dbPath)) {
    throw new Error('Database file not found. Nothing to backup.')
  }

  // Read the database file
  const dbContent = fs.readFileSync(dbPath)

  // Create backup manifest
  const manifest = {
    version: '1.0',
    createdAt: new Date().toISOString(),
    appVersion: app.getVersion(),
    fileSize: dbContent.length
  }

  const manifestBuffer = Buffer.from(JSON.stringify(manifest), 'utf-8')
  const manifestLenBuffer = Buffer.alloc(4)
  manifestLenBuffer.writeUInt32BE(manifestBuffer.length, 0)

  // Combine: manifest_length (4B) + manifest + db_data
  const plaintext = Buffer.concat([manifestLenBuffer, manifestBuffer, dbContent])

  // Encrypt
  const salt = crypto.randomBytes(SALT_LENGTH)
  const iv = crypto.randomBytes(IV_LENGTH)
  const key = deriveKey(passphrase, salt)

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()

  // File: magic (8B) + salt (32B) + iv (16B) + tag (16B) + data
  const magic = Buffer.from('AMCHRDB1', 'utf-8') // 8 bytes magic header
  const finalBuffer = Buffer.concat([magic, salt, iv, tag, encrypted])

  fs.writeFileSync(outputPath, finalBuffer)

  return {
    filePath: outputPath,
    fileSizeBytes: finalBuffer.length
  }
}

// ─────────────────────────────────────────────────────────────
// Restore from encrypted backup
// ─────────────────────────────────────────────────────────────
export async function restoreBackup(
  backupPath: string,
  passphrase: string
): Promise<{ manifest: Record<string, unknown> }> {
  if (!fs.existsSync(backupPath)) {
    throw new Error('Backup file not found.')
  }

  const fileBuffer = fs.readFileSync(backupPath)

  // Verify magic header
  const magic = fileBuffer.subarray(0, 8).toString('utf-8')
  if (magic !== 'AMCHRDB1') {
    throw new Error('Invalid backup file format. Not an AMC HR backup.')
  }

  const salt = fileBuffer.subarray(8, 8 + SALT_LENGTH)
  const iv = fileBuffer.subarray(8 + SALT_LENGTH, 8 + SALT_LENGTH + IV_LENGTH)
  const tag = fileBuffer.subarray(8 + SALT_LENGTH + IV_LENGTH, 8 + SALT_LENGTH + IV_LENGTH + TAG_LENGTH)
  const encryptedData = fileBuffer.subarray(8 + SALT_LENGTH + IV_LENGTH + TAG_LENGTH)

  const key = deriveKey(passphrase, salt)

  let decrypted: Buffer
  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
    decipher.setAuthTag(tag)
    decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()])
  } catch {
    throw new Error('Decryption failed. Incorrect passphrase or corrupted backup.')
  }

  // Parse manifest
  const manifestLen = decrypted.readUInt32BE(0)
  const manifestBuffer = decrypted.subarray(4, 4 + manifestLen)
  const manifest = JSON.parse(manifestBuffer.toString('utf-8'))
  const dbContent = decrypted.subarray(4 + manifestLen)

  // Restore database
  const userDataPath = app.getPath('userData')
  const dbDir = path.join(userDataPath, 'database')
  const dbPath = path.join(dbDir, 'amc_hr.db')
  const backupOfCurrent = path.join(dbDir, `amc_hr_before_restore_${Date.now()}.db`)

  // Backup current DB before overwriting
  if (fs.existsSync(dbPath)) {
    fs.copyFileSync(dbPath, backupOfCurrent)
  }

  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true })
  fs.writeFileSync(dbPath, dbContent)

  return { manifest }
}

// ─────────────────────────────────────────────────────────────
// Verify backup file integrity (without restoring)
// ─────────────────────────────────────────────────────────────
export async function verifyBackup(
  backupPath: string,
  passphrase: string
): Promise<{ valid: boolean; manifest?: Record<string, unknown>; error?: string }> {
  try {
    const { manifest } = await restoreBackupDryRun(backupPath, passphrase)
    return { valid: true, manifest }
  } catch (err) {
    return { valid: false, error: String(err) }
  }
}

async function restoreBackupDryRun(
  backupPath: string,
  passphrase: string
): Promise<{ manifest: Record<string, unknown> }> {
  const fileBuffer = fs.readFileSync(backupPath)
  const magic = fileBuffer.subarray(0, 8).toString('utf-8')
  if (magic !== 'AMCHRDB1') throw new Error('Invalid backup file')

  const salt = fileBuffer.subarray(8, 8 + SALT_LENGTH)
  const iv = fileBuffer.subarray(8 + SALT_LENGTH, 8 + SALT_LENGTH + IV_LENGTH)
  const tag = fileBuffer.subarray(8 + SALT_LENGTH + IV_LENGTH, 8 + SALT_LENGTH + IV_LENGTH + TAG_LENGTH)
  const encryptedData = fileBuffer.subarray(8 + SALT_LENGTH + IV_LENGTH + TAG_LENGTH)

  const key = deriveKey(passphrase, salt)
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)
  const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()])

  const manifestLen = decrypted.readUInt32BE(0)
  const manifest = JSON.parse(decrypted.subarray(4, 4 + manifestLen).toString('utf-8'))

  return { manifest }
}
