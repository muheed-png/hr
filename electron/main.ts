import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import path from 'path'
import { initDatabase, changeDatabasePassphrase, resetDatabaseFactoryReset, dbRun, dbGet, dbAll } from './db/connection'
import * as authService from './services/authService'
import * as employeeService from './services/employeeService'
import * as attendanceService from './services/attendanceService'
import * as payrollService from './services/payrollService'
import * as leaveService from './services/leaveService'
import * as reportService from './services/reportService'
import * as backupService from './services/backupService'
import * as companyService from './services/companyService'
import * as licenseService from './services/licenseService'
import * as fileStore from './utils/fileStore'
import { calculateGratuity } from './utils/uaeLaw'
import { v4 as uuidv4 } from 'uuid'
import dayjs from 'dayjs'

// ─────────────────────────────────────────────────────────────
// App security: disable navigation and new windows
// ─────────────────────────────────────────────────────────────
app.on('web-contents-created', (_, contents) => {
  contents.on('will-navigate', (event) => event.preventDefault())
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
})

function getPreloadPath(): string {
  const fs = require('fs')
  const candidates = [
    path.join(__dirname, '../preload/preload.js'),
    path.join(__dirname, '../preload/index.js'),
    path.join(__dirname, '../../out/preload/preload.js'),
    path.join(app.getAppPath(), 'out/preload/preload.js'),
    path.join(__dirname, 'preload.js')
  ]
  for (const p of candidates) {
    if (fs.existsSync(p)) return p
  }
  return path.join(__dirname, '../preload/preload.js')
}

// ─────────────────────────────────────────────────────────────
// Create main window
// ─────────────────────────────────────────────────────────────
function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    titleBarStyle: 'default',
    show: false,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  })

  win.setMenuBarVisibility(false)

  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools()
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  win.once('ready-to-show', () => {
    win.show()
    win.maximize()
  })

  return win
}

app.whenReady().then(() => {
  createWindow()
  registerAllIpcHandlers()

  // Auto Updater configuration
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  if (process.env.NODE_ENV !== 'development') {
    autoUpdater.checkForUpdatesAndNotify().catch(err => {
      console.log('Auto-updater background check:', String(err))
    })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// ─────────────────────────────────────────────────────────────
// Helper: wrap handlers with error catching
// ─────────────────────────────────────────────────────────────
function handle(channel: string, handler: (...args: unknown[]) => Promise<unknown>): void {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { success: true, data: await handler(...args) }
    } catch (err) {
      console.error(`[IPC Error] ${channel}:`, err)
      return { success: false, error: String(err) }
    }
  })
}

// ─────────────────────────────────────────────────────────────
// Register all IPC handlers
// ─────────────────────────────────────────────────────────────
function registerAllIpcHandlers(): void {

  // ── Setup & DB Init ──────────────────────────────────────────
  handle('setup:isFirstRun', async () => {
    const hasDb = require('fs').existsSync(
      path.join(app.getPath('userData'), 'database', 'amc_hr.db.enc')
    )
    return { isFirstRun: !hasDb }
  })

  handle('setup:initDb', async (passphrase: string) => {
    await initDatabase(passphrase)
    const hasUser = await authService.hasAnyUser()
    return { initialized: true, needsFirstAdmin: !hasUser }
  })

  handle('setup:firstAdmin', async (data: { username: string; fullName: string; password: string; passphrase: string }) => {
    await initDatabase(data.passphrase)
    const user = await authService.createUser({
      username: data.username,
      fullName: data.fullName,
      password: data.password,
      role: 'ADMIN'
    })
    const loginResult = await authService.login(data.username, data.password)
    return { user, token: loginResult?.token }
  })

  handle('setup:factoryReset', async () => {
    resetDatabaseFactoryReset()
    return { isFirstRun: true }
  })

  // ── Auth ─────────────────────────────────────────────────────
  handle('auth:login', async (data: { username: string; password: string }) => {
    return authService.login(data.username, data.password)
  })

  handle('auth:changePassword', async (data: { userId: string; current: string; newPass: string }) => {
    return authService.changePassword(data.userId, data.current, data.newPass)
  })

  handle('auth:listUsers', async () => authService.listUsers())

  handle('auth:createUser', async (data: { username: string; fullName: string; password: string; role: 'ADMIN' | 'HR_MANAGER' | 'ACCOUNTANT' }) => {
    return authService.createUser(data)
  })

  handle('auth:setUserActive', async (data: { userId: string; isActive: boolean }) => {
    return authService.setUserActive(data.userId, data.isActive)
  })

  handle('auth:resetPasswordWithDbPassphrase', async (data: { dbPassphrase: string; username: string; newPassword: string }) => {
    return authService.resetPasswordWithDbPassphrase(data)
  })

  handle('auth:adminResetPassword', async (data: { targetUserId: string; newPassword: string }) => {
    return authService.adminResetPassword(data.targetUserId, data.newPassword)
  })

  // ── Employees ────────────────────────────────────────────────
  handle('employees:list', async (opts: object) => {
    return employeeService.listEmployees(opts as Parameters<typeof employeeService.listEmployees>[0])
  })

  handle('employees:getById', async (id: string) => {
    return employeeService.getEmployeeById(id)
  })

  handle('employees:create', async (data: { data: object; salary: object }) => {
    return employeeService.createEmployee(
      data.data as Parameters<typeof employeeService.createEmployee>[0],
      data.salary as Parameters<typeof employeeService.createEmployee>[1]
    )
  })

  handle('employees:update', async (data: { id: string; data: object }) => {
    return employeeService.updateEmployee(data.id, data.data as Parameters<typeof employeeService.updateEmployee>[1])
  })

  handle('employees:terminate', async (data: { id: string; data: object }) => {
    return employeeService.terminateEmployee(data.id, data.data as Parameters<typeof employeeService.terminateEmployee>[1])
  })

  handle('employees:expiryAlerts', async () => {
    return employeeService.getExpiryAlerts()
  })

  handle('employees:dashboardStats', async () => {
    return employeeService.getDashboardStats()
  })

  handle('employees:updateSalary', async (data: { employeeId: string; data: object }) => {
    return employeeService.updateSalaryStructure(data.employeeId, data.data as Parameters<typeof employeeService.updateSalaryStructure>[1])
  })

  handle('employees:exportExcel', async () => {
    const excelPath = await employeeService.exportStaffRegisterExcel()
    await shell.openPath(path.dirname(excelPath))
    return excelPath
  })

  handle('employees:downloadTemplate', async () => {
    const templatePath = await employeeService.generateStaffImportTemplate()
    await shell.openPath(path.dirname(templatePath))
    return templatePath
  })

  handle('employees:selectImportFile', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'Excel / CSV Files', extensions: ['xlsx', 'xls', 'csv'] }
      ]
    })
    return result.canceled ? null : result.filePaths[0]
  })

  handle('employees:importExcel', async (data: { filePath?: string } | string) => {
    const filePath = typeof data === 'string' ? data : (data?.filePath || '')
    return employeeService.importStaffFromExcel(filePath)
  })

  // ── Documents ────────────────────────────────────────────────
  handle('documents:selectFile', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'Documents', extensions: ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'] }
      ]
    })
    return result.canceled ? null : result.filePaths[0]
  })

  handle('documents:upload', async (data: { employeeCode: string; filePath: string; meta: object }) => {
    const meta = data.meta as { docType: string; docLabel?: string; expiryDate?: string; employeeId: string; uploadedBy?: string }
    const passphrase = 'AMC-DOC-ENCRYPT'
    const { encryptedPath } = await fileStore.encryptAndStoreFile(data.filePath, data.employeeCode, passphrase)
    const origName = path.basename(data.filePath)
    const mimeType = getMimeType(origName)
    const fileSize = require('fs').statSync(data.filePath).size
    const id = uuidv4()

    dbRun(`
      INSERT INTO employee_documents (id, employee_id, doc_type, doc_label, encrypted_file_path, original_file_name, mime_type, file_size_bytes, expiry_date, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [id, meta.employeeId, meta.docType, meta.docLabel || null, encryptedPath, origName, mimeType, fileSize, meta.expiryDate || null, meta.uploadedBy || null])

    return id
  })

  handle('documents:listByEmployee', async (data: { employeeId: string }) => {
    return dbAll('SELECT * FROM employee_documents WHERE employee_id = ?', [data.employeeId])
  })

  handle('documents:open', async (data: { relativePath: string }) => {
    const passphrase = 'AMC-DOC-ENCRYPT'
    const decrypted = await fileStore.decryptFile(data.relativePath, passphrase)
    const tempDir = app.getPath('temp')
    const tempFile = path.join(tempDir, `amc_doc_${Date.now()}`)
    require('fs').writeFileSync(tempFile, decrypted)
    await shell.openPath(tempFile)
    return true
  })

  handle('documents:delete', async (data: { docId: string }) => {
    const doc = dbGet<{ encrypted_file_path: string }>('SELECT encrypted_file_path FROM employee_documents WHERE id = ?', [data.docId])
    if (doc?.encrypted_file_path) fileStore.deleteEncryptedFile(doc.encrypted_file_path)
    dbRun('DELETE FROM employee_documents WHERE id = ?', [data.docId])
    return true
  })

  // ── Attendance ───────────────────────────────────────────────
  handle('attendance:selectFile', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'Attendance Files', extensions: ['xlsx', 'xls', 'csv'] }
      ]
    })
    return result.canceled ? null : result.filePaths[0]
  })

  handle('attendance:parseFile', async (data: { filePath: string }) => {
    return attendanceService.parseAttendanceFile(data.filePath)
  })

  handle('attendance:parseBiometricFile', async (data: { filePath: string; companyId?: string }) => {
    return attendanceService.parseBiometricAttendanceFile(data.filePath, data.companyId)
  })

  handle('attendance:linkDevice', async (data: { employeeId: string; deviceId: string }) => {
    return attendanceService.linkDeviceIdToEmployee(data.employeeId, data.deviceId)
  })

  handle('attendance:process', async (data: {
    rows: object[]
    mapping: object
    periodMonth: number
    periodYear: number
    fileName: string
    importedBy?: string
  }) => {
    const mapping = data.mapping as attendanceService.ColumnMapping
    const importId = await attendanceService.createImportSession({
      fileName: data.fileName,
      periodMonth: data.periodMonth,
      periodYear: data.periodYear,
      totalRows: data.rows.length,
      columnMapping: mapping,
      importedBy: data.importedBy
    })
    return attendanceService.processAttendance(
      importId,
      data.rows as attendanceService.RawAttendanceRow[],
      mapping,
      data.periodMonth,
      data.periodYear
    )
  })

  handle('attendance:monthlySummary', async (data: { month: number; year: number }) => {
    return attendanceService.getMonthlyAttendanceSummary(data.month, data.year)
  })

  handle('attendance:listImports', async () => {
    return attendanceService.listImportSessions()
  })

  handle('attendance:getRecords', async (data: { employeeId: string; month: number; year: number }) => {
    const startDate = `${data.year}-${String(data.month).padStart(2, '0')}-01`
    const endDate = dayjs(startDate).endOf('month').format('YYYY-MM-DD')
    return dbAll('SELECT * FROM attendance_records WHERE employee_id = ? AND date >= ? AND date <= ?', [data.employeeId, startDate, endDate])
  })

  handle('attendance:saveManualRecord', async (data: object) => {
    return attendanceService.saveManualAttendanceRecord(data as Parameters<typeof attendanceService.saveManualAttendanceRecord>[0])
  })

  handle('attendance:getMonthlyRecords', async (data: { month: number; year: number; companyId?: string }) => {
    return attendanceService.getAttendanceRecordsForMonth(data.month, data.year, data.companyId)
  })

  handle('attendance:saveMonthlySummaryCount', async (data: object) => {
    return attendanceService.saveMonthlySummaryCount(data as Parameters<typeof attendanceService.saveMonthlySummaryCount>[0])
  })

  handle('attendance:generateMonthlySummaryTemplate', async (data: { month: number; year: number; companyId?: string }) => {
    return attendanceService.generateMonthlySummaryTemplate(data.month, data.year, data.companyId)
  })

  handle('attendance:importMonthlySummaryExcel', async (data: { filePath: string; month: number; year: number }) => {
    return attendanceService.importMonthlySummaryExcel(data.filePath, data.month, data.year)
  })



  // ── Payroll ──────────────────────────────────────────────────
  handle('payroll:getOrCreate', async (data: { month: number; year: number }) => {
    return payrollService.getOrCreatePayrollRun(data.month, data.year, 'system')
  })

  handle('payroll:calculate', async (data: { runId: string; month: number; year: number }) => {
    return payrollService.calculatePayroll(data.runId, data.month, data.year)
  })

  handle('payroll:finalize', async (data: { runId: string; entries: object[]; salaryDate: string }) => {
    return payrollService.finalizePayroll(
      data.runId,
      data.entries as Parameters<typeof payrollService.finalizePayroll>[1],
      data.salaryDate,
      'system'
    )
  })

  handle('payroll:addAdjustment', async (data: object) => {
    return payrollService.addAdjustment(data as Parameters<typeof payrollService.addAdjustment>[0])
  })

  handle('payroll:listRuns', async () => payrollService.listPayrollRuns())

  handle('payroll:getEntries', async (data: { runId: string }) => {
    return payrollService.getPayrollEntries(data.runId)
  })

  handle('payroll:generateWps', async (data: { runId: string }) => {
    const sifPath = await payrollService.generateWpsSif(data.runId)
    await shell.openPath(path.dirname(sifPath))
    return sifPath
  })

  handle('payroll:exportExcel', async (data: { runId: string }) => {
    const excelPath = await reportService.generatePayrollExcel(data.runId)
    await shell.openPath(path.dirname(excelPath))
    return excelPath
  })

  handle('payroll:getPayslipData', async (data: { runId: string; employeeId: string }) => {
    return reportService.getPayslipData(data.runId, data.employeeId)
  })

  handle('payroll:getAllPayslipData', async (data: { runId: string }) => {
    return reportService.getAllPayslipData(data.runId)
  })

  // ── Leave ────────────────────────────────────────────────────
  handle('leave:submit', async (data: object) => {
    return leaveService.submitLeaveRequest(data as Parameters<typeof leaveService.submitLeaveRequest>[0])
  })

  handle('leave:approve', async (data: { leaveId: string; userId: string }) => {
    return leaveService.approveLeave(data.leaveId, data.userId)
  })

  handle('leave:reject', async (data: { leaveId: string; userId: string }) => {
    return leaveService.rejectLeave(data.leaveId, data.userId)
  })

  handle('leave:list', async (opts: object) => {
    return leaveService.listLeaveRequests(opts as Parameters<typeof leaveService.listLeaveRequests>[0])
  })

  handle('leave:balance', async (data: { employeeId: string; year: number }) => {
    return leaveService.getLeaveBalance(data.employeeId, data.year)
  })

  handle('leave:allBalances', async (data: { year?: number }) => {
    return leaveService.getAllLeaveBalances(data?.year || dayjs().year())
  })

  // ── Settings ─────────────────────────────────────────────────
  handle('settings:get', async () => {
    return dbGet('SELECT * FROM company_settings LIMIT 1')
  })

  handle('settings:update', async (data: object) => {
    const entries = Object.entries(data as Record<string, unknown>)
    if (entries.length > 0) {
      const setClauses = entries.map(([k]) => `${k} = ?`).join(', ')
      const values = entries.map(([, v]) => v)
      dbRun(`UPDATE company_settings SET ${setClauses}, updated_at = datetime('now') WHERE id = 1`, values as (string | number)[])
    }
    return dbGet('SELECT * FROM company_settings LIMIT 1')
  })

  handle('settings:getDepartments', async () => {
    return dbAll('SELECT * FROM departments ORDER BY name')
  })

  handle('settings:createDepartment', async (data: { name: string; nameAr?: string }) => {
    const id = uuidv4()
    dbRun('INSERT INTO departments (id, name, name_ar) VALUES (?, ?, ?)', [id, data.name, data.nameAr || null])
    return id
  })

  handle('settings:getHolidays', async (data: { year: number }) => {
    return dbAll('SELECT * FROM public_holidays WHERE year = ? ORDER BY date', [data.year])
  })

  handle('settings:addHoliday', async (data: { date: string; name: string; nameAr?: string }) => {
    const year = parseInt(data.date.split('-')[0])
    const id = uuidv4()
    dbRun('INSERT INTO public_holidays (id, date, name, name_ar, year) VALUES (?, ?, ?, ?, ?)', [id, data.date, data.name, data.nameAr || null, year])
    return id
  })

  handle('settings:deleteHoliday', async (data: { id: string }) => {
    dbRun('DELETE FROM public_holidays WHERE id = ?', [data.id])
    return true
  })

  handle('settings:selectBackupPath', async () => {
    const result = await dialog.showSaveDialog({
      defaultPath: `AMC_HR_Backup_${dayjs().format('YYYY-MM-DD')}.enc`,
      filters: [{ name: 'Encrypted Backup', extensions: ['enc'] }]
    })
    return result.canceled ? null : result.filePath
  })

  handle('settings:selectRestorePath', async () => {
    const result = await dialog.showOpenDialog({
      filters: [{ name: 'Encrypted Backup', extensions: ['enc'] }],
      properties: ['openFile']
    })
    return result.canceled ? null : result.filePaths[0]
  })

  handle('settings:changeDbPassphrase', async (data: { newPassphrase: string }) => {
    changeDatabasePassphrase(data.newPassphrase)
    return true
  })

  // ── System Downloads & Files ─────────────────────────────────
  handle('system:openDownloadsFolder', async () => {
    const downloadsDir = app.getPath('downloads')
    shell.openPath(downloadsDir)
    return downloadsDir
  })

  handle('system:showItemInFolder', async (data: { filePath: string }) => {
    if (data.filePath) {
      shell.showItemInFolder(data.filePath)
      return true
    }
    return false
  })

  // ── Backup ───────────────────────────────────────────────────
  handle('backup:create', async (data: { passphrase: string; outputPath: string }) => {
    return backupService.createBackup(data.passphrase, data.outputPath)
  })

  handle('backup:restore', async (data: { backupPath: string; passphrase: string }) => {
    return backupService.restoreBackup(data.backupPath, data.passphrase)
  })

  handle('backup:verify', async (data: { backupPath: string; passphrase: string }) => {
    return backupService.verifyBackup(data.backupPath, data.passphrase)
  })

  // ── Gratuity ─────────────────────────────────────────────────
  handle('gratuity:calculate', async (data: { employeeId: string; endDate: string; type: string }) => {
    const emp = dbGet<{ id: string; date_of_joining: string }>('SELECT id, date_of_joining FROM employees WHERE id = ?', [data.employeeId])
    if (!emp) throw new Error('Employee not found')

    const sal = dbGet<{ basic_salary: number }>(
      'SELECT basic_salary FROM salary_structures WHERE employee_id = ? AND is_active = 1 LIMIT 1',
      [data.employeeId]
    )

    const basic = sal?.basic_salary ?? 0
    const result = calculateGratuity(
      basic,
      emp.date_of_joining,
      data.endDate,
      data.type as 'TERMINATION' | 'RESIGNATION' | 'MUTUAL'
    )

    dbRun(`
      INSERT INTO gratuity_calculations (
        id, employee_id, calculation_date, calculation_type, date_of_joining, date_of_end,
        years_of_service, basic_salary_at_calc, daily_rate, gratuity_days_1to5,
        gratuity_days_above5, total_gratuity_days, total_gratuity_amount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      uuidv4(), data.employeeId, dayjs().format('YYYY-MM-DD'),
      data.type === 'MUTUAL' ? 'TERMINATION' : data.type,
      emp.date_of_joining, data.endDate, result.yearsOfService, basic,
      result.dailyRate, result.daysFor1To5Years, result.daysForAbove5Years,
      result.totalDays, result.totalAmount
    ])

    return result
  })

  handle('gratuity:history', async (data: { employeeId: string }) => {
    return dbAll('SELECT * FROM gratuity_calculations WHERE employee_id = ? ORDER BY calculation_date DESC', [data.employeeId])
  })

  // ── Companies / Branches (Multi-TRN) ─────────────────────────
  handle('companies:list', async () => companyService.listCompanies())
  handle('companies:getById', async (data: { id: string }) => companyService.getCompanyById(data.id))
  handle('companies:create', async (data: object) => companyService.createCompany(data as Parameters<typeof companyService.createCompany>[0]))
  handle('companies:update', async (data: { id: string; data: object }) => companyService.updateCompany(data.id, data.data as Parameters<typeof companyService.updateCompany>[1]))

  // ── Commercial Licensing & Copyright ────────────────────────
  handle('license:getDetails', async () => licenseService.getLicenseDetails())
  handle('license:activate', async (data: { licenseKey: string; licensedTo?: string }) => licenseService.activateLicenseKey(data.licenseKey, data.licensedTo))

  // ── Shell ────────────────────────────────────────────────────
  handle('shell:openPath', async (data: { filePath: string }) => {
    await shell.openPath(data.filePath)
    return true
  })

  handle('shell:showSaveDialog', async (opts: object) => {
    const result = await dialog.showSaveDialog(opts as Electron.SaveDialogOptions)
    return result.canceled ? null : result.filePath
  })

  handle('shell:showOpenDialog', async (opts: object) => {
    const result = await dialog.showOpenDialog(opts as Electron.OpenDialogOptions)
    return result.canceled ? null : result.filePaths
  })
}

// ─────────────────────────────────────────────────────────────
// Helper
// ─────────────────────────────────────────────────────────────
function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase()
  const mimes: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  }
  return mimes[ext ?? ''] ?? 'application/octet-stream'
}
