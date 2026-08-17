import { sqliteTable, text, integer, real, blob } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

// ─────────────────────────────────────────────────────────────
// HELPER: timestamp defaults
// ─────────────────────────────────────────────────────────────
const timestamps = {
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull()
}

// ─────────────────────────────────────────────────────────────
// 1. USERS (App Login Accounts)
// ─────────────────────────────────────────────────────────────
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').unique().notNull(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash').notNull(),  // Argon2id
  role: text('role', { enum: ['ADMIN', 'HR_MANAGER', 'ACCOUNTANT'] }).notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).default(true).notNull(),
  lastLogin: text('last_login'),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 2. COMPANY SETTINGS
// ─────────────────────────────────────────────────────────────
export const companySettings = sqliteTable('company_settings', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyName: text('company_name').notNull(),
  companyNameAr: text('company_name_ar'),
  licenseNumber: text('license_number'),
  trn: text('trn'),                               // Tax Registration Number
  address: text('address'),
  phone: text('phone'),
  email: text('email'),
  logoPath: text('logo_path'),                    // Local path to logo file
  // WPS / Bank
  wpsEmployerId: text('wps_employer_id'),         // UAE Central Bank WPS ID
  wpsAgentId: text('wps_agent_id'),
  bankName: text('bank_name'),
  bankAccount: text('bank_account'),
  bankRoutingCode: text('bank_routing_code'),
  // Payroll Policy
  dailyRateBase: text('daily_rate_base', { enum: ['BASIC', 'GROSS'] }).default('BASIC').notNull(),
  workingDaysPerMonth: integer('working_days_per_month').default(30).notNull(),
  weekendDays: text('weekend_days').default('["5","6"]').notNull(), // JSON array: 5=Fri,6=Sat
  overtimeGracePeriodMin: integer('overtime_grace_period_min').default(15).notNull(),
  lateGracePeriodMin: integer('late_grace_period_min').default(15).notNull(),
  leaveSalaryBase: text('leave_salary_base', { enum: ['BASIC', 'BASIC_HOUSING', 'GROSS'] }).default('BASIC_HOUSING').notNull(),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 3. DEPARTMENTS
// ─────────────────────────────────────────────────────────────
export const departments = sqliteTable('departments', {
  id: text('id').primaryKey(),
  name: text('name').unique().notNull(),
  nameAr: text('name_ar'),
  isActive: integer('is_active', { mode: 'boolean' }).default(true).notNull(),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 4. EMPLOYEES — Full UAE-Compliant Profile
// ─────────────────────────────────────────────────────────────
export const employees = sqliteTable('employees', {
  id: text('id').primaryKey(),
  employeeCode: text('employee_code').unique().notNull(),

  // Personal Info
  fullName: text('full_name').notNull(),
  fullNameAr: text('full_name_ar'),
  nationality: text('nationality').notNull(),
  dateOfBirth: text('date_of_birth'),
  gender: text('gender', { enum: ['MALE', 'FEMALE'] }),
  maritalStatus: text('marital_status', { enum: ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'] }),
  religion: text('religion'),
  personalEmail: text('personal_email'),
  personalPhone: text('personal_phone'),
  emergencyContact: text('emergency_contact'),
  emergencyPhone: text('emergency_phone'),

  // Employment Info
  departmentId: text('department_id').references(() => departments.id),
  designation: text('designation').notNull(),
  reportingTo: text('reporting_to').references((): ReturnType<typeof employees._.columns.id.getSQL> => employees.id),
  contractType: text('contract_type', { enum: ['LIMITED', 'UNLIMITED'] }).notNull(),
  dateOfJoining: text('date_of_joining').notNull(),
  probationEndDate: text('probation_end_date'),
  contractEndDate: text('contract_end_date'),                      // For LIMITED contracts
  employmentStatus: text('employment_status', {
    enum: ['ACTIVE', 'PROBATION', 'RESIGNED', 'TERMINATED', 'ON_LEAVE']
  }).default('ACTIVE').notNull(),
  terminationDate: text('termination_date'),
  terminationReason: text('termination_reason'),

  // UAE Identity & Visa Documents
  emiratesId: text('emirates_id'),
  emiratesIdExpiry: text('emirates_id_expiry'),
  passportNumber: text('passport_number'),
  passportExpiry: text('passport_expiry'),
  visaNumber: text('visa_number'),
  visaType: text('visa_type'),                                      // Employment / Investor / etc.
  visaExpiry: text('visa_expiry'),
  visaSponsor: text('visa_sponsor'),
  labourCardNumber: text('labour_card_number'),
  labourCardExpiry: text('labour_card_expiry'),
  workPermitNumber: text('work_permit_number'),
  workPermitExpiry: text('work_permit_expiry'),

  // Healthcare Professional Licensing (DOH/MOH/DHA)
  healthcareLicenseNumber: text('healthcare_license_number'),
  licenseAuthority: text('license_authority', { enum: ['DOH', 'MOH', 'DHA', 'HAAD', 'OTHER'] }),
  licenseCategory: text('license_category'),                        // Doctor, Nurse, Pharmacist, etc.
  licenseExpiry: text('license_expiry'),
  licenseSpecialty: text('license_specialty'),

  // Malpractice Insurance
  malpracticeInsurer: text('malpractice_insurer'),
  malpracticePolicyNumber: text('malpractice_policy_number'),
  malpracticeExpiry: text('malpractice_expiry'),

  // BLS/ACLS
  blsAclsCertType: text('bls_acls_cert_type', { enum: ['BLS', 'ACLS', 'BOTH'] }),
  blsAclsExpiry: text('bls_acls_expiry'),

  // Bank / WPS
  bankIban: text('bank_iban'),
  bankName: text('bank_name'),
  bankRoutingCode: text('bank_routing_code'),
  wpsPersonId: text('wps_person_id'),                               // UAE WPS MOL Employee ID

  // Photo
  photoPath: text('photo_path'),

  notes: text('notes'),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 5. SALARY STRUCTURES
// ─────────────────────────────────────────────────────────────
export const salaryStructures = sqliteTable('salary_structures', {
  id: text('id').primaryKey(),
  employeeId: text('employee_id').references(() => employees.id).notNull(),
  effectiveFrom: text('effective_from').notNull(),
  basicSalary: real('basic_salary').notNull(),
  housingAllowance: real('housing_allowance').default(0).notNull(),
  transportAllowance: real('transport_allowance').default(0).notNull(),
  foodAllowance: real('food_allowance').default(0),
  telephoneAllowance: real('telephone_allowance').default(0),
  otherAllowance: real('other_allowance').default(0),
  otherAllowanceLabel: text('other_allowance_label'),
  grossSalary: real('gross_salary').notNull(),                       // Computed but stored for audit
  currency: text('currency').default('AED').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).default(true).notNull(),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 6. EMPLOYEE DOCUMENTS (Encrypted file vault metadata)
// ─────────────────────────────────────────────────────────────
export const employeeDocuments = sqliteTable('employee_documents', {
  id: text('id').primaryKey(),
  employeeId: text('employee_id').references(() => employees.id).notNull(),
  docType: text('doc_type', {
    enum: ['PASSPORT', 'EMIRATES_ID', 'VISA', 'LABOUR_CARD', 'WORK_PERMIT',
           'HEALTHCARE_LICENSE', 'MALPRACTICE_INSURANCE', 'BLS_ACLS',
           'CONTRACT', 'EDUCATIONAL_CERT', 'OTHER']
  }).notNull(),
  docLabel: text('doc_label'),
  encryptedFilePath: text('encrypted_file_path'),                  // AES-256-GCM encrypted on disk
  originalFileName: text('original_file_name'),
  mimeType: text('mime_type'),
  fileSizeBytes: integer('file_size_bytes'),
  expiryDate: text('expiry_date'),
  notes: text('notes'),
  uploadedBy: text('uploaded_by').references(() => users.id),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 7. PUBLIC HOLIDAYS
// ─────────────────────────────────────────────────────────────
export const publicHolidays = sqliteTable('public_holidays', {
  id: text('id').primaryKey(),
  date: text('date').unique().notNull(),                            // YYYY-MM-DD
  name: text('name').notNull(),
  nameAr: text('name_ar'),
  year: integer('year').notNull(),
  isOptional: integer('is_optional', { mode: 'boolean' }).default(false).notNull(),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 8. ATTENDANCE IMPORT SESSIONS
// ─────────────────────────────────────────────────────────────
export const attendanceImports = sqliteTable('attendance_imports', {
  id: text('id').primaryKey(),
  fileName: text('file_name').notNull(),
  periodMonth: integer('period_month').notNull(),
  periodYear: integer('period_year').notNull(),
  totalRows: integer('total_rows').notNull(),
  processedRows: integer('processed_rows').notNull(),
  errorRows: integer('error_rows').default(0).notNull(),
  columnMapping: text('column_mapping').notNull(),                  // JSON
  status: text('status', { enum: ['PENDING', 'PROCESSED', 'FINALIZED'] }).default('PENDING').notNull(),
  importedBy: text('imported_by').references(() => users.id),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 9. ATTENDANCE RECORDS (Processed daily)
// ─────────────────────────────────────────────────────────────
export const attendanceRecords = sqliteTable('attendance_records', {
  id: text('id').primaryKey(),
  employeeId: text('employee_id').references(() => employees.id).notNull(),
  importId: text('import_id').references(() => attendanceImports.id),
  date: text('date').notNull(),                                     // YYYY-MM-DD
  dayType: text('day_type', { enum: ['WORKDAY', 'WEEKEND', 'PUBLIC_HOLIDAY'] }).notNull(),
  checkIn: text('check_in'),                                        // HH:mm
  checkOut: text('check_out'),                                      // HH:mm
  shiftHours: real('shift_hours'),                                  // Standard shift duration
  workedHours: real('worked_hours'),
  lateMinutes: integer('late_minutes').default(0),
  earlyDepartureMinutes: integer('early_departure_minutes').default(0),
  normalOtHours: real('normal_ot_hours').default(0),
  holidayOtHours: real('holiday_ot_hours').default(0),
  status: text('status', {
    enum: ['PRESENT', 'ABSENT', 'HALF_DAY', 'ANNUAL_LEAVE', 'SICK_LEAVE',
           'UNPAID_LEAVE', 'PUBLIC_HOLIDAY', 'WEEKEND', 'MISSING_PUNCH']
  }).notNull(),
  notes: text('notes'),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 10. LEAVE REQUESTS
// ─────────────────────────────────────────────────────────────
export const leaveRequests = sqliteTable('leave_requests', {
  id: text('id').primaryKey(),
  employeeId: text('employee_id').references(() => employees.id).notNull(),
  leaveType: text('leave_type', {
    enum: ['ANNUAL', 'SICK', 'EMERGENCY', 'MATERNITY', 'PATERNITY', 'UNPAID', 'COMPENSATORY']
  }).notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  totalDays: real('total_days').notNull(),
  reason: text('reason'),
  status: text('status', { enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] }).default('PENDING').notNull(),
  approvedBy: text('approved_by').references(() => users.id),
  approvedAt: text('approved_at'),
  sickDays100pct: real('sick_days_100pct').default(0),              // Days at full pay
  sickDays50pct: real('sick_days_50pct').default(0),                // Days at 50% pay
  sickDaysUnpaid: real('sick_days_unpaid').default(0),              // Unpaid sick days
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 11. LEAVE BALANCES (Annual snapshot per employee)
// ─────────────────────────────────────────────────────────────
export const leaveBalances = sqliteTable('leave_balances', {
  id: text('id').primaryKey(),
  employeeId: text('employee_id').references(() => employees.id).notNull(),
  year: integer('year').notNull(),
  openingBalance: real('opening_balance').default(0).notNull(),     // Carried over
  accrued: real('accrued').default(0).notNull(),                    // Earned this year
  taken: real('taken').default(0).notNull(),
  pending: real('pending').default(0).notNull(),                    // Approved but not yet taken
  encashed: real('encashed').default(0).notNull(),
  closingBalance: real('closing_balance').default(0).notNull(),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 12. PAYROLL RUNS (Monthly batch header)
// ─────────────────────────────────────────────────────────────
export const payrollRuns = sqliteTable('payroll_runs', {
  id: text('id').primaryKey(),
  periodMonth: integer('period_month').notNull(),
  periodYear: integer('period_year').notNull(),
  salaryDate: text('salary_date'),
  status: text('status', { enum: ['DRAFT', 'PREVIEWED', 'FINALIZED', 'SIF_EXPORTED'] }).default('DRAFT').notNull(),
  totalEmployees: integer('total_employees').default(0).notNull(),
  totalGross: real('total_gross').default(0).notNull(),
  totalDeductions: real('total_deductions').default(0).notNull(),
  totalNet: real('total_net').default(0).notNull(),
  sifFilePath: text('sif_file_path'),
  notes: text('notes'),
  createdBy: text('created_by').references(() => users.id),
  finalizedBy: text('finalized_by').references(() => users.id),
  finalizedAt: text('finalized_at'),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 13. PAYROLL ENTRIES (Per-employee payslip)
// ─────────────────────────────────────────────────────────────
export const payrollEntries = sqliteTable('payroll_entries', {
  id: text('id').primaryKey(),
  payrollRunId: text('payroll_run_id').references(() => payrollRuns.id).notNull(),
  employeeId: text('employee_id').references(() => employees.id).notNull(),

  // Salary components
  basicSalary: real('basic_salary').notNull(),
  housingAllowance: real('housing_allowance').default(0).notNull(),
  transportAllowance: real('transport_allowance').default(0).notNull(),
  otherAllowances: real('other_allowances').default(0).notNull(),
  grossSalary: real('gross_salary').notNull(),

  // Attendance summary
  workingDays: integer('working_days').notNull(),
  presentDays: real('present_days').notNull(),
  absentDays: real('absent_days').default(0).notNull(),
  annualLeaveDays: real('annual_leave_days').default(0).notNull(),
  sickLeave100Days: real('sick_leave_100_days').default(0).notNull(),
  sickLeave50Days: real('sick_leave_50_days').default(0).notNull(),
  sickLeaveUnpaidDays: real('sick_leave_unpaid_days').default(0).notNull(),
  unpaidLeaveDays: real('unpaid_leave_days').default(0).notNull(),
  lateDeductionDays: real('late_deduction_days').default(0).notNull(),

  // Earnings
  attendanceEarnings: real('attendance_earnings').notNull(),
  normalOtHours: real('normal_ot_hours').default(0).notNull(),
  normalOtAmount: real('normal_ot_amount').default(0).notNull(),
  holidayOtHours: real('holiday_ot_hours').default(0).notNull(),
  holidayOtAmount: real('holiday_ot_amount').default(0).notNull(),
  manualAdditions: real('manual_additions').default(0).notNull(),
  manualAdditionsNote: text('manual_additions_note'),

  // Deductions
  absentDeduction: real('absent_deduction').default(0).notNull(),
  sickLeaveDeduction: real('sick_leave_deduction').default(0).notNull(),
  lateDeduction: real('late_deduction').default(0).notNull(),
  manualDeductions: real('manual_deductions').default(0).notNull(),
  manualDeductionsNote: text('manual_deductions_note'),

  // Totals
  totalEarnings: real('total_earnings').notNull(),
  totalDeductions: real('total_deductions').notNull(),
  netSalary: real('net_salary').notNull(),

  // WPS
  iban: text('iban'),
  bankRoutingCode: text('bank_routing_code'),
  daysWorked: integer('days_worked').notNull(),

  payslipHash: text('payslip_hash'),                                // SHA-256 for QR code authenticity
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 14. PAYROLL ADJUSTMENTS (Manual per employee per run)
// ─────────────────────────────────────────────────────────────
export const payrollAdjustments = sqliteTable('payroll_adjustments', {
  id: text('id').primaryKey(),
  payrollRunId: text('payroll_run_id').references(() => payrollRuns.id).notNull(),
  employeeId: text('employee_id').references(() => employees.id).notNull(),
  type: text('type', { enum: ['ADDITION', 'DEDUCTION'] }).notNull(),
  category: text('category'),                                       // Bonus, Advance, Penalty, etc.
  amount: real('amount').notNull(),
  description: text('description'),
  addedBy: text('added_by').references(() => users.id),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 15. GRATUITY / EOSB CALCULATIONS
// ─────────────────────────────────────────────────────────────
export const gratuityCalculations = sqliteTable('gratuity_calculations', {
  id: text('id').primaryKey(),
  employeeId: text('employee_id').references(() => employees.id).notNull(),
  calculationDate: text('calculation_date').notNull(),
  calculationType: text('calculation_type', { enum: ['ANNUAL_SNAPSHOT', 'TERMINATION', 'RESIGNATION'] }).notNull(),
  dateOfJoining: text('date_of_joining').notNull(),
  dateOfEnd: text('date_of_end').notNull(),
  yearsOfService: real('years_of_service').notNull(),
  basicSalaryAtCalc: real('basic_salary_at_calc').notNull(),
  dailyRate: real('daily_rate').notNull(),
  gratuityDays1to5: real('gratuity_days_1_to_5').notNull(),         // 21 days/year
  gratuityDaysAbove5: real('gratuity_days_above_5').notNull(),      // 30 days/year
  totalGratuityDays: real('total_gratuity_days').notNull(),
  totalGratuityAmount: real('total_gratuity_amount').notNull(),
  leaveBalanceDays: real('leave_balance_days').default(0),
  leaveEncashmentAmount: real('leave_encashment_amount').default(0),
  notes: text('notes'),
  calculatedBy: text('calculated_by').references(() => users.id),
  ...timestamps
})

// ─────────────────────────────────────────────────────────────
// 16. AUDIT LOG
// ─────────────────────────────────────────────────────────────
export const auditLog = sqliteTable('audit_log', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  action: text('action').notNull(),
  tableName: text('table_name'),
  recordId: text('record_id'),
  oldValues: text('old_values'),                                    // JSON
  newValues: text('new_values'),                                    // JSON
  ipAddress: text('ip_address'),
  ...timestamps
})

// Type exports for use in services
export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Employee = typeof employees.$inferSelect
export type NewEmployee = typeof employees.$inferInsert
export type SalaryStructure = typeof salaryStructures.$inferSelect
export type NewSalaryStructure = typeof salaryStructures.$inferInsert
export type AttendanceRecord = typeof attendanceRecords.$inferSelect
export type PayrollRun = typeof payrollRuns.$inferSelect
export type PayrollEntry = typeof payrollEntries.$inferSelect
export type LeaveRequest = typeof leaveRequests.$inferSelect
export type GratuityCalculation = typeof gratuityCalculations.$inferSelect
export type Department = typeof departments.$inferSelect
