/**
 * AMC HR — Database Connection (sql.js + AES-256-GCM encryption)
 *
 * Architecture:
 *  • sql.js is a WebAssembly build of SQLite — zero native compilation required.
 *  • The entire SQLite database is stored as an encrypted blob on disk using
 *    AES-256-GCM (Node.js crypto). The database is decrypted into memory on
 *    startup and re-encrypted on every write (dirty-tracking via a flush timer).
 *  • This is functionally equivalent to SQLCipher: data-at-rest is always
 *    AES-256 encrypted; the plaintext database never persists to disk.
 */

import initSqlJs, { Database } from 'sql.js'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { app } from 'electron'

// ─────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────
const ALGORITHM = 'aes-256-gcm'
const SALT_LEN = 32
const IV_LEN = 16
const TAG_LEN = 16
const KEY_LEN = 32
const PBKDF2_ITER = 150000
const MAGIC = Buffer.from('AMCHRDB2', 'utf-8') // 8 bytes

let _db: Database | null = null
let _passphrase: string | null = null
let _dbPath: string | null = null
let _dirty = false
let _flushTimer: ReturnType<typeof setInterval> | null = null

// ─────────────────────────────────────────────────────────────
// Key derivation
// ─────────────────────────────────────────────────────────────
function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(passphrase, salt, PBKDF2_ITER, KEY_LEN, 'sha256')
}

// ─────────────────────────────────────────────────────────────
// Encrypt a raw SQLite Buffer → encrypted file buffer
// ─────────────────────────────────────────────────────────────
function encryptDb(data: Buffer, passphrase: string): Buffer {
  const salt = crypto.randomBytes(SALT_LEN)
  const iv = crypto.randomBytes(IV_LEN)
  const key = deriveKey(passphrase, salt)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([MAGIC, salt, iv, tag, encrypted])
}

// ─────────────────────────────────────────────────────────────
// Decrypt file buffer → raw SQLite Buffer
// ─────────────────────────────────────────────────────────────
function decryptDb(fileBuffer: Buffer, passphrase: string): Buffer {
  const magic = fileBuffer.subarray(0, 8)
  if (!magic.equals(MAGIC)) {
    throw new Error('Invalid database file. Incorrect passphrase or corrupted file.')
  }
  const salt = fileBuffer.subarray(8, 8 + SALT_LEN)
  const iv   = fileBuffer.subarray(8 + SALT_LEN, 8 + SALT_LEN + IV_LEN)
  const tag  = fileBuffer.subarray(8 + SALT_LEN + IV_LEN, 8 + SALT_LEN + IV_LEN + TAG_LEN)
  const enc  = fileBuffer.subarray(8 + SALT_LEN + IV_LEN + TAG_LEN)

  const key = deriveKey(passphrase, salt)
  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(enc), decipher.final()])
  } catch {
    throw new Error('Decryption failed. Wrong passphrase or corrupted database.')
  }
}

// ─────────────────────────────────────────────────────────────
// Flush in-memory DB → encrypted file
// ─────────────────────────────────────────────────────────────
export function flushToFile(): void {
  if (!_db || !_passphrase || !_dbPath || !_dirty) return
  const data = _db.export()
  const encrypted = encryptDb(Buffer.from(data), _passphrase)
  // Write atomically: temp file → rename
  const tmp = _dbPath + '.tmp'
  fs.writeFileSync(tmp, encrypted)
  fs.renameSync(tmp, _dbPath)
  _dirty = false
}

// ─────────────────────────────────────────────────────────────
// Mark DB dirty after every write (called from service layer)
// ─────────────────────────────────────────────────────────────
export function markDirty(): void {
  _dirty = true
}

// ─────────────────────────────────────────────────────────────
// Change Database Encryption Passphrase (re-encrypts DB file)
// ─────────────────────────────────────────────────────────────
export function changeDatabasePassphrase(newPassphrase: string): void {
  if (!_db) throw new Error('Database is not initialized.')
  _passphrase = newPassphrase
  _dirty = true
  flushToFile()
}

// ─────────────────────────────────────────────────────────────
// Factory Reset / Erase Database
// ─────────────────────────────────────────────────────────────
export function resetDatabaseFactoryReset(): void {
  if (_dbPath && fs.existsSync(_dbPath)) {
    // Make a safety copy before deletion
    const backupCopy = _dbPath + `.bak_${Date.now()}`
    fs.copyFileSync(_dbPath, backupCopy)
    fs.unlinkSync(_dbPath)
  }
  _db = null
  _passphrase = null
  _dirty = false
}

// ─────────────────────────────────────────────────────────────
// Initialize (or open) the encrypted database
// ─────────────────────────────────────────────────────────────
export async function initDatabase(passphrase: string): Promise<void> {
  if (_db && _passphrase === passphrase) return // already open

  _passphrase = passphrase
  const userDataPath = app.getPath('userData')
  const dbDir = path.join(userDataPath, 'database')
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true })
  _dbPath = path.join(dbDir, 'amc_hr.db.enc')

  // Load sql.js WASM
  const SQL = await initSqlJs({
    // sql.js ships the WASM file as part of the package
    locateFile: (file: string) => {
      // In production (packaged), look in app resources; in dev use node_modules
      const resourcesPath = process.resourcesPath
        ? path.join(process.resourcesPath, 'node_modules', 'sql.js', 'dist', file)
        : path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', file)
      if (fs.existsSync(resourcesPath)) return resourcesPath
      return path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', file)
    }
  })

  if (fs.existsSync(_dbPath)) {
    // Existing DB: decrypt and load
    try {
      const fileBuffer = fs.readFileSync(_dbPath)
      const rawSqlite = decryptDb(fileBuffer, passphrase)
      _db = new SQL.Database(rawSqlite)
    } catch (err) {
      console.warn('⚠️ Existing DB file decryption failed (likely different passphrase from previous run). Creating backup & initializing fresh database:', err)
      const bakPath = _dbPath + `.bak_${Date.now()}`
      fs.renameSync(_dbPath, bakPath)
      _db = new SQL.Database()
    }
  } else {
    // First run: create fresh DB
    _db = new SQL.Database()
  }

  // Apply performance pragmas
  _db.run(`PRAGMA journal_mode = MEMORY;`)
  _db.run(`PRAGMA foreign_keys = ON;`)
  _db.run(`PRAGMA synchronous = NORMAL;`)

  // Run schema migrations
  await runMigrations()

  // Auto-flush every 30 seconds
  if (_flushTimer) clearInterval(_flushTimer)
  _flushTimer = setInterval(flushToFile, 30_000)

  // Flush on process exit
  process.on('exit', flushToFile)
  process.on('SIGINT', () => { flushToFile(); process.exit() })
}

// ─────────────────────────────────────────────────────────────
// Expose the raw sql.js Database instance
// ─────────────────────────────────────────────────────────────
export function getDb(): Database {
  if (!_db) throw new Error('Database is not initialized. Call initDatabase() first.')
  return _db
}

export function isDatabaseInitialized(): boolean {
  return _db !== null
}

// ─────────────────────────────────────────────────────────────
// Typed query helpers (mimic Drizzle-like interface)
// ─────────────────────────────────────────────────────────────
type SqlParams = (string | number | null | Uint8Array)[]

export function dbRun(sql: string, params: SqlParams = []): void {
  if (!_db) throw new Error('DB not initialized')
  _db.run(sql, params)
  _dirty = true
}

export function dbGet<T = Record<string, unknown>>(sql: string, params: SqlParams = []): T | null {
  if (!_db) throw new Error('DB not initialized')
  const stmt = _db.prepare(sql)
  stmt.bind(params)
  if (stmt.step()) {
    const row = stmt.getAsObject() as unknown as T
    stmt.free()
    return row
  }
  stmt.free()
  return null
}

export function dbAll<T = Record<string, unknown>>(sql: string, params: SqlParams = []): T[] {
  if (!_db) throw new Error('DB not initialized')
  const stmt = _db.prepare(sql)
  stmt.bind(params)
  const rows: T[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as unknown as T)
  }
  stmt.free()
  return rows
}

// ─────────────────────────────────────────────────────────────
// Schema migrations
// ─────────────────────────────────────────────────────────────
async function runMigrations(): Promise<void> {
  if (!_db) return

  // Create schema_migrations table
  _db.run(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version   INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  const applied = dbAll<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version')
  const versions = new Set(applied.map(r => r.version))

  if (!versions.has(1)) {
    _db.run(`
      -- ── Company Settings ────────────────────────────────────
      CREATE TABLE IF NOT EXISTS company_settings (
        id INTEGER PRIMARY KEY DEFAULT 1,
        company_name          TEXT NOT NULL DEFAULT 'AMC Medical Centre',
        company_name_ar       TEXT,
        license_number        TEXT,
        trn                   TEXT,
        address               TEXT,
        city                  TEXT,
        emirate               TEXT DEFAULT 'Abu Dhabi',
        phone                 TEXT,
        email                 TEXT,
        wps_employer_id       TEXT,
        wps_agent_id          TEXT,
        daily_rate_base       TEXT DEFAULT 'BASIC',
        leave_salary_base     TEXT DEFAULT 'BASIC_HOUSING',
        weekend_days          TEXT DEFAULT '["5","6"]',
        ot_normal_multiplier  REAL DEFAULT 1.25,
        ot_holiday_multiplier REAL DEFAULT 1.5,
        ot_friday_multiplier  REAL DEFAULT 1.5,
        late_grace_period_min INTEGER DEFAULT 15,
        late_deduction_policy TEXT DEFAULT 'NONE',
        created_at            TEXT DEFAULT (datetime('now')),
        updated_at            TEXT DEFAULT (datetime('now'))
      );
      INSERT OR IGNORE INTO company_settings (id) VALUES (1);

      -- ── Departments ──────────────────────────────────────────
      CREATE TABLE IF NOT EXISTS departments (
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL UNIQUE,
        name_ar    TEXT,
        created_at TEXT DEFAULT (datetime('now'))
      );

      -- ── System Users ─────────────────────────────────────────
      CREATE TABLE IF NOT EXISTS system_users (
        id              TEXT PRIMARY KEY,
        username        TEXT NOT NULL UNIQUE,
        full_name       TEXT NOT NULL,
        password_hash   TEXT NOT NULL,
        role            TEXT NOT NULL DEFAULT 'HR_MANAGER',
        is_active       INTEGER NOT NULL DEFAULT 1,
        last_login      TEXT,
        failed_attempts INTEGER DEFAULT 0,
        locked_until    TEXT,
        created_at      TEXT DEFAULT (datetime('now')),
        updated_at      TEXT DEFAULT (datetime('now'))
      );

      -- ── Employees ────────────────────────────────────────────
      CREATE TABLE IF NOT EXISTS employees (
        id                        TEXT PRIMARY KEY,
        employee_code             TEXT NOT NULL UNIQUE,
        full_name                 TEXT NOT NULL,
        full_name_ar              TEXT,
        nationality               TEXT NOT NULL,
        date_of_birth             TEXT,
        gender                    TEXT,
        marital_status            TEXT,
        religion                  TEXT,
        personal_email            TEXT,
        personal_phone            TEXT,
        emergency_contact         TEXT,
        emergency_phone           TEXT,
        department_id             TEXT REFERENCES departments(id),
        designation               TEXT NOT NULL,
        contract_type             TEXT NOT NULL DEFAULT 'UNLIMITED',
        employment_status         TEXT NOT NULL DEFAULT 'PROBATION',
        date_of_joining           TEXT NOT NULL,
        probation_end_date        TEXT,
        contract_end_date         TEXT,
        date_of_termination       TEXT,
        termination_reason        TEXT,
        emirates_id               TEXT,
        emirates_id_expiry        TEXT,
        passport_number           TEXT,
        passport_expiry           TEXT,
        visa_number               TEXT,
        visa_type                 TEXT,
        visa_expiry               TEXT,
        visa_sponsor              TEXT,
        labour_card_number        TEXT,
        labour_card_expiry        TEXT,
        work_permit_number        TEXT,
        work_permit_expiry        TEXT,
        healthcare_license_number TEXT,
        license_authority         TEXT,
        license_category          TEXT,
        license_expiry            TEXT,
        license_specialty         TEXT,
        malpractice_insurer       TEXT,
        malpractice_policy_number TEXT,
        malpractice_expiry        TEXT,
        bls_acls_cert_type        TEXT,
        bls_acls_expiry           TEXT,
        bank_iban                 TEXT,
        bank_name                 TEXT,
        bank_routing_code         TEXT,
        wps_person_id             TEXT,
        notes                     TEXT,
        created_at                TEXT DEFAULT (datetime('now')),
        updated_at                TEXT DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_emp_code ON employees(employee_code);
      CREATE INDEX IF NOT EXISTS idx_emp_status ON employees(employment_status);

      -- ── Salary Structures ─────────────────────────────────────
      CREATE TABLE IF NOT EXISTS salary_structures (
        id                   TEXT PRIMARY KEY,
        employee_id          TEXT NOT NULL REFERENCES employees(id),
        basic_salary         REAL NOT NULL DEFAULT 0,
        housing_allowance    REAL DEFAULT 0,
        transport_allowance  REAL DEFAULT 0,
        food_allowance       REAL DEFAULT 0,
        telephone_allowance  REAL DEFAULT 0,
        other_allowance      REAL DEFAULT 0,
        other_allowance_label TEXT,
        gross_salary         REAL NOT NULL DEFAULT 0,
        effective_from       TEXT NOT NULL,
        is_active            INTEGER DEFAULT 1,
        created_at           TEXT DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_sal_emp ON salary_structures(employee_id, is_active);

      -- ── Employee Documents ────────────────────────────────────
      CREATE TABLE IF NOT EXISTS employee_documents (
        id                   TEXT PRIMARY KEY,
        employee_id          TEXT NOT NULL REFERENCES employees(id),
        doc_type             TEXT NOT NULL,
        doc_label            TEXT,
        encrypted_file_path  TEXT,
        original_file_name   TEXT,
        mime_type            TEXT,
        file_size_bytes      INTEGER,
        expiry_date          TEXT,
        uploaded_by          TEXT,
        uploaded_at          TEXT DEFAULT (datetime('now'))
      );

      -- ── Attendance Imports ───────────────────────────────────
      CREATE TABLE IF NOT EXISTS attendance_imports (
        id              TEXT PRIMARY KEY,
        file_name       TEXT NOT NULL,
        period_month    INTEGER NOT NULL,
        period_year     INTEGER NOT NULL,
        total_rows      INTEGER DEFAULT 0,
        processed_rows  INTEGER DEFAULT 0,
        error_rows      INTEGER DEFAULT 0,
        column_mapping  TEXT,
        status          TEXT DEFAULT 'PROCESSING',
        imported_by     TEXT,
        imported_at     TEXT DEFAULT (datetime('now'))
      );

      -- ── Attendance Records ───────────────────────────────────
      CREATE TABLE IF NOT EXISTS attendance_records (
        id              TEXT PRIMARY KEY,
        employee_id     TEXT NOT NULL REFERENCES employees(id),
        import_id       TEXT REFERENCES attendance_imports(id),
        date            TEXT NOT NULL,
        check_in        TEXT,
        check_out       TEXT,
        shift_hours     REAL DEFAULT 8,
        worked_hours    REAL DEFAULT 0,
        ot_hours_normal REAL DEFAULT 0,
        ot_hours_holiday REAL DEFAULT 0,
        ot_hours_friday REAL DEFAULT 0,
        late_minutes    INTEGER DEFAULT 0,
        status          TEXT DEFAULT 'PRESENT',
        notes           TEXT,
        UNIQUE(employee_id, date)
      );
      CREATE INDEX IF NOT EXISTS idx_att_emp_date ON attendance_records(employee_id, date);

      -- ── Payroll Runs ─────────────────────────────────────────
      CREATE TABLE IF NOT EXISTS payroll_runs (
        id               TEXT PRIMARY KEY,
        period_month     INTEGER NOT NULL,
        period_year      INTEGER NOT NULL,
        status           TEXT NOT NULL DEFAULT 'DRAFT',
        total_employees  INTEGER DEFAULT 0,
        total_gross      REAL DEFAULT 0,
        total_deductions REAL DEFAULT 0,
        total_net        REAL DEFAULT 0,
        salary_date      TEXT,
        created_by       TEXT,
        finalized_by     TEXT,
        finalized_at     TEXT,
        created_at       TEXT DEFAULT (datetime('now')),
        UNIQUE(period_month, period_year)
      );

      -- ── Payroll Entries ───────────────────────────────────────
      CREATE TABLE IF NOT EXISTS payroll_entries (
        id                       TEXT PRIMARY KEY,
        payroll_run_id           TEXT NOT NULL REFERENCES payroll_runs(id),
        employee_id              TEXT NOT NULL REFERENCES employees(id),
        basic_salary             REAL DEFAULT 0,
        housing_allowance        REAL DEFAULT 0,
        transport_allowance      REAL DEFAULT 0,
        other_allowances         REAL DEFAULT 0,
        gross_salary             REAL DEFAULT 0,
        working_days             INTEGER DEFAULT 30,
        present_days             INTEGER DEFAULT 0,
        absent_days              INTEGER DEFAULT 0,
        annual_leave_days        INTEGER DEFAULT 0,
        sick_leave_100_days      INTEGER DEFAULT 0,
        sick_leave_50_days       INTEGER DEFAULT 0,
        sick_leave_unpaid_days   INTEGER DEFAULT 0,
        normal_ot_hours          REAL DEFAULT 0,
        holiday_ot_hours         REAL DEFAULT 0,
        friday_ot_hours          REAL DEFAULT 0,
        normal_ot_amount         REAL DEFAULT 0,
        holiday_ot_amount        REAL DEFAULT 0,
        absent_deduction         REAL DEFAULT 0,
        sick_leave_deduction     REAL DEFAULT 0,
        late_deduction           REAL DEFAULT 0,
        manual_additions         REAL DEFAULT 0,
        manual_additions_note    TEXT,
        manual_deductions        REAL DEFAULT 0,
        manual_deductions_note   TEXT,
        total_earnings           REAL DEFAULT 0,
        total_deductions         REAL DEFAULT 0,
        net_salary               REAL DEFAULT 0,
        iban                     TEXT,
        wps_person_id            TEXT,
        payslip_hash             TEXT,
        UNIQUE(payroll_run_id, employee_id)
      );

      -- ── Payroll Adjustments ──────────────────────────────────
      CREATE TABLE IF NOT EXISTS payroll_adjustments (
        id              TEXT PRIMARY KEY,
        payroll_run_id  TEXT NOT NULL REFERENCES payroll_runs(id),
        employee_id     TEXT NOT NULL REFERENCES employees(id),
        type            TEXT NOT NULL,
        category        TEXT,
        amount          REAL NOT NULL DEFAULT 0,
        note            TEXT,
        applied_by      TEXT,
        created_at      TEXT DEFAULT (datetime('now'))
      );

      -- ── Leave Requests ───────────────────────────────────────
      CREATE TABLE IF NOT EXISTS leave_requests (
        id            TEXT PRIMARY KEY,
        employee_id   TEXT NOT NULL REFERENCES employees(id),
        leave_type    TEXT NOT NULL,
        start_date    TEXT NOT NULL,
        end_date      TEXT NOT NULL,
        total_days    REAL NOT NULL DEFAULT 0,
        status        TEXT NOT NULL DEFAULT 'PENDING',
        reason        TEXT,
        approved_by   TEXT,
        approved_at   TEXT,
        rejected_by   TEXT,
        rejected_at   TEXT,
        payroll_run_id TEXT,
        created_at    TEXT DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_leave_emp ON leave_requests(employee_id, status);

      -- ── Leave Balances ───────────────────────────────────────
      CREATE TABLE IF NOT EXISTS leave_balances (
        id              TEXT PRIMARY KEY,
        employee_id     TEXT NOT NULL REFERENCES employees(id),
        year            INTEGER NOT NULL,
        opening_balance REAL DEFAULT 0,
        accrued         REAL DEFAULT 0,
        taken           REAL DEFAULT 0,
        encashed        REAL DEFAULT 0,
        closing_balance REAL DEFAULT 0,
        UNIQUE(employee_id, year)
      );

      -- ── Public Holidays ──────────────────────────────────────
      CREATE TABLE IF NOT EXISTS public_holidays (
        id       TEXT PRIMARY KEY,
        date     TEXT NOT NULL UNIQUE,
        name     TEXT NOT NULL,
        name_ar  TEXT,
        year     INTEGER NOT NULL
      );

      -- ── Gratuity Calculations ────────────────────────────────
      CREATE TABLE IF NOT EXISTS gratuity_calculations (
        id                    TEXT PRIMARY KEY,
        employee_id           TEXT NOT NULL REFERENCES employees(id),
        calculation_date      TEXT NOT NULL,
        calculation_type      TEXT NOT NULL,
        date_of_joining       TEXT NOT NULL,
        date_of_end           TEXT NOT NULL,
        years_of_service      REAL NOT NULL,
        basic_salary_at_calc  REAL NOT NULL,
        daily_rate            REAL NOT NULL,
        gratuity_days_1to5    REAL DEFAULT 0,
        gratuity_days_above5  REAL DEFAULT 0,
        total_gratuity_days   REAL NOT NULL,
        total_gratuity_amount REAL NOT NULL,
        notes                 TEXT,
        created_at            TEXT DEFAULT (datetime('now'))
      );
    `)

    _db.run(`INSERT INTO schema_migrations (version) VALUES (1)`)
    _dirty = true
    flushToFile()
  }

  // ── Migration v2: Multi-Company / Multi-Branch / Multi-TRN Support ────────
  if (!versions.has(2)) {
    _db.run(`
      CREATE TABLE IF NOT EXISTS companies (
        id               TEXT PRIMARY KEY,
        code             TEXT NOT NULL UNIQUE,
        company_name     TEXT NOT NULL,
        company_name_ar  TEXT,
        license_number   TEXT,
        trn              TEXT,
        address          TEXT,
        emirate          TEXT DEFAULT 'Abu Dhabi',
        phone            TEXT,
        email            TEXT,
        wps_employer_id  TEXT,
        wps_agent_id     TEXT,
        is_active        INTEGER DEFAULT 1,
        created_at       TEXT DEFAULT (datetime('now')),
        updated_at       TEXT DEFAULT (datetime('now'))
      );

      INSERT OR IGNORE INTO companies (id, code, company_name, license_number, trn, wps_employer_id, wps_agent_id)
      VALUES (
        'comp_default', 'MAIN', 'MKA Medical Centre', 'CN-1234567', '100012345600003', 'MOL123456789', 'EBILAEADXXX'
      );

      -- Add company_id to employees if not exists
      PRAGMA foreign_keys = OFF;
      ALTER TABLE employees ADD COLUMN company_id TEXT REFERENCES companies(id) DEFAULT 'comp_default';
      ALTER TABLE payroll_runs ADD COLUMN company_id TEXT REFERENCES companies(id) DEFAULT 'comp_default';
      PRAGMA foreign_keys = ON;
    `)

    _db.run(`INSERT INTO schema_migrations (version) VALUES (2)`)
    _dirty = true
    flushToFile()
  }

  // ── Migration v3: Monthly Attendance Summary Overrides & Direct Counts ───
  if (!versions.has(3)) {
    _db.run(`
      CREATE TABLE IF NOT EXISTS monthly_attendance_summary (
        id                    TEXT PRIMARY KEY,
        employee_id           TEXT NOT NULL REFERENCES employees(id),
        month                 INTEGER NOT NULL,
        year                  INTEGER NOT NULL,
        present_days          REAL DEFAULT 0,
        absent_days           REAL DEFAULT 0,
        sick_days             REAL DEFAULT 0,
        vacation_days         REAL DEFAULT 0,
        holiday_days          REAL DEFAULT 0,
        replacement_days      REAL DEFAULT 0,
        weekoff_days          REAL DEFAULT 0,
        total_ot_normal       REAL DEFAULT 0,
        total_ot_holiday      REAL DEFAULT 0,
        total_late_minutes    INTEGER DEFAULT 0,
        notes                 TEXT,
        updated_at            TEXT DEFAULT (datetime('now')),
        UNIQUE(employee_id, month, year)
      );
    `)

    _db.run(`INSERT INTO schema_migrations (version) VALUES (3)`)
    _dirty = true
    flushToFile()
  }
}
