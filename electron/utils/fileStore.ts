import { app } from 'electron'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
const TAG_LENGTH = 16
const SALT_LENGTH = 32
const KEY_LENGTH = 32
const ITERATIONS = 100000

// ─────────────────────────────────────────────────────────────
// Derive encryption key from master passphrase + salt
// ─────────────────────────────────────────────────────────────
function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(passphrase, salt, ITERATIONS, KEY_LENGTH, 'sha256')
}

// ─────────────────────────────────────────────────────────────
// Get the documents storage directory
// ─────────────────────────────────────────────────────────────
function getDocumentsDir(): string {
  const userDataPath = app.getPath('userData')
  const docsDir = path.join(userDataPath, 'documents')
  if (!fs.existsSync(docsDir)) {
    fs.mkdirSync(docsDir, { recursive: true })
  }
  return docsDir
}

function getEmployeeDocDir(employeeCode: string): string {
  const empDir = path.join(getDocumentsDir(), employeeCode)
  if (!fs.existsSync(empDir)) {
    fs.mkdirSync(empDir, { recursive: true })
  }
  return empDir
}

// ─────────────────────────────────────────────────────────────
// Encrypt a file and save it to the encrypted store
// Returns the encrypted file path (relative to userData)
// ─────────────────────────────────────────────────────────────
export async function encryptAndStoreFile(
  sourcePath: string,
  employeeCode: string,
  passphrase: string
): Promise<{ encryptedPath: string; fileHash: string }> {
  const salt = crypto.randomBytes(SALT_LENGTH)
  const iv = crypto.randomBytes(IV_LENGTH)
  const key = deriveKey(passphrase, salt)

  const fileContent = fs.readFileSync(sourcePath)
  const originalHash = crypto.createHash('sha256').update(fileContent).digest('hex')

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(fileContent), cipher.final()])
  const tag = cipher.getAuthTag()

  // File format: SALT (32) + IV (16) + TAG (16) + ENCRYPTED_DATA
  const finalBuffer = Buffer.concat([salt, iv, tag, encrypted])

  const destDir = getEmployeeDocDir(employeeCode)
  const encFileName = `${originalHash}.enc`
  const encFilePath = path.join(destDir, encFileName)

  fs.writeFileSync(encFilePath, finalBuffer)

  // Return relative path from userData
  const relativePath = path.relative(app.getPath('userData'), encFilePath)
  return { encryptedPath: relativePath, fileHash: originalHash }
}

// ─────────────────────────────────────────────────────────────
// Decrypt a file from the encrypted store and return Buffer
// ─────────────────────────────────────────────────────────────
export async function decryptFile(
  relativePath: string,
  passphrase: string
): Promise<Buffer> {
  const fullPath = path.join(app.getPath('userData'), relativePath)

  if (!fs.existsSync(fullPath)) {
    throw new Error(`Encrypted file not found: ${relativePath}`)
  }

  const fileBuffer = fs.readFileSync(fullPath)

  const salt = fileBuffer.subarray(0, SALT_LENGTH)
  const iv = fileBuffer.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH)
  const tag = fileBuffer.subarray(SALT_LENGTH + IV_LENGTH, SALT_LENGTH + IV_LENGTH + TAG_LENGTH)
  const encryptedData = fileBuffer.subarray(SALT_LENGTH + IV_LENGTH + TAG_LENGTH)

  const key = deriveKey(passphrase, salt)

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)

  return Buffer.concat([decipher.update(encryptedData), decipher.final()])
}

// ─────────────────────────────────────────────────────────────
// Delete an encrypted file from the store
// ─────────────────────────────────────────────────────────────
export function deleteEncryptedFile(relativePath: string): void {
  const fullPath = path.join(app.getPath('userData'), relativePath)
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath)
  }
}

// ─────────────────────────────────────────────────────────────
// Check if a file exists in the store
// ─────────────────────────────────────────────────────────────
export function encryptedFileExists(relativePath: string): boolean {
  const fullPath = path.join(app.getPath('userData'), relativePath)
  return fs.existsSync(fullPath)
}

export { getDocumentsDir }
