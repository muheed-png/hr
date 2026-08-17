import { contextBridge, ipcRenderer } from 'electron'

// ─────────────────────────────────────────────────────────────
// Safe IPC API exposed to renderer via contextBridge
// All Node.js and Electron access is gated through this bridge
// ─────────────────────────────────────────────────────────────
const api = {
  // ── DB / Setup
  setup: {
    isFirstRun: () => ipcRenderer.invoke('setup:isFirstRun'),
    initDb: (passphrase: string) => ipcRenderer.invoke('setup:initDb', passphrase),
    setupFirstAdmin: (data: { username: string; fullName: string; password: string; passphrase: string }) =>
      ipcRenderer.invoke('setup:firstAdmin', data),
    factoryReset: () => ipcRenderer.invoke('setup:factoryReset')
  },

  // ── Auth
  auth: {
    login: (username: string, password: string) => ipcRenderer.invoke('auth:login', { username, password }),
    changePassword: (userId: string, current: string, newPass: string) =>
      ipcRenderer.invoke('auth:changePassword', { userId, current, newPass }),
    listUsers: () => ipcRenderer.invoke('auth:listUsers'),
    createUser: (data: object) => ipcRenderer.invoke('auth:createUser', data),
    setUserActive: (userId: string, isActive: boolean) => ipcRenderer.invoke('auth:setUserActive', { userId, isActive }),
    resetPasswordWithDbPassphrase: (data: object) => ipcRenderer.invoke('auth:resetPasswordWithDbPassphrase', data),
    adminResetPassword: (data: object) => ipcRenderer.invoke('auth:adminResetPassword', data)
  },

  // ── Employees
  employees: {
    list: (opts: object) => ipcRenderer.invoke('employees:list', opts),
    getById: (id: string) => ipcRenderer.invoke('employees:getById', id),
    create: (data: object, salary: object) => ipcRenderer.invoke('employees:create', { data, salary }),
    update: (id: string, data: object) => ipcRenderer.invoke('employees:update', { id, data }),
    terminate: (id: string, data: object) => ipcRenderer.invoke('employees:terminate', { id, data }),
    getExpiryAlerts: () => ipcRenderer.invoke('employees:expiryAlerts'),
    getDashboardStats: () => ipcRenderer.invoke('employees:dashboardStats'),
    updateSalary: (employeeId: string, data: object) => ipcRenderer.invoke('employees:updateSalary', { employeeId, data }),
    exportExcel: () => ipcRenderer.invoke('employees:exportExcel'),
    downloadTemplate: () => ipcRenderer.invoke('employees:downloadTemplate'),
    selectImportFile: () => ipcRenderer.invoke('employees:selectImportFile'),
    importExcel: (filePath: string) => ipcRenderer.invoke('employees:importExcel', { filePath })
  },

  // ── Documents
  documents: {
    upload: (employeeCode: string, filePath: string, meta: object) =>
      ipcRenderer.invoke('documents:upload', { employeeCode, filePath, meta }),
    open: (relativePath: string) => ipcRenderer.invoke('documents:open', { relativePath }),
    delete: (docId: string) => ipcRenderer.invoke('documents:delete', { docId }),
    listByEmployee: (employeeId: string) => ipcRenderer.invoke('documents:listByEmployee', { employeeId }),
    selectFile: () => ipcRenderer.invoke('documents:selectFile')
  },

  // ── Attendance
  attendance: {
    selectFile: () => ipcRenderer.invoke('attendance:selectFile'),
    parseFile: (filePath: string) => ipcRenderer.invoke('attendance:parseFile', { filePath }),
    parseBiometricFile: (filePath: string, companyId?: string) =>
      ipcRenderer.invoke('attendance:parseBiometricFile', { filePath, companyId }),
    linkDevice: (employeeId: string, deviceId: string) =>
      ipcRenderer.invoke('attendance:linkDevice', { employeeId, deviceId }),
    process: (data: object) => ipcRenderer.invoke('attendance:process', data),
    getMonthlySummary: (month: number, year: number, companyId?: string) =>
      ipcRenderer.invoke('attendance:monthlySummary', { month, year, companyId }),
    listImports: () => ipcRenderer.invoke('attendance:listImports'),
    getRecords: (employeeId: string, month: number, year: number) =>
      ipcRenderer.invoke('attendance:getRecords', { employeeId, month, year }),
    saveManualRecord: (data: object) => ipcRenderer.invoke('attendance:saveManualRecord', data),
    getMonthlyRecords: (month: number, year: number, companyId?: string) =>
      ipcRenderer.invoke('attendance:getMonthlyRecords', { month, year, companyId }),
    saveMonthlySummaryCount: (data: object) => ipcRenderer.invoke('attendance:saveMonthlySummaryCount', data),
    generateMonthlySummaryTemplate: (month: number, year: number, companyId?: string) =>
      ipcRenderer.invoke('attendance:generateMonthlySummaryTemplate', { month, year, companyId }),
    importMonthlySummaryExcel: (filePath: string, month: number, year: number) =>
      ipcRenderer.invoke('attendance:importMonthlySummaryExcel', { filePath, month, year })
  },

  // ── Payroll
  payroll: {
    getOrCreate: (month: number, year: number) => ipcRenderer.invoke('payroll:getOrCreate', { month, year }),
    calculate: (runId: string, month: number, year: number) =>
      ipcRenderer.invoke('payroll:calculate', { runId, month, year }),
    finalize: (runId: string, entries: object[], salaryDate: string) =>
      ipcRenderer.invoke('payroll:finalize', { runId, entries, salaryDate }),
    addAdjustment: (data: object) => ipcRenderer.invoke('payroll:addAdjustment', data),
    listRuns: () => ipcRenderer.invoke('payroll:listRuns'),
    getEntries: (runId: string) => ipcRenderer.invoke('payroll:getEntries', { runId }),
    generateWps: (runId: string) => ipcRenderer.invoke('payroll:generateWps', { runId }),
    exportExcel: (runId: string) => ipcRenderer.invoke('payroll:exportExcel', { runId }),
    getPayslipData: (runId: string, employeeId: string) =>
      ipcRenderer.invoke('payroll:getPayslipData', { runId, employeeId }),
    getAllPayslipData: (runId: string) => ipcRenderer.invoke('payroll:getAllPayslipData', { runId })
  },

  // ── Leave
  leave: {
    submit: (data: object) => ipcRenderer.invoke('leave:submit', data),
    approve: (leaveId: string, userId: string) => ipcRenderer.invoke('leave:approve', { leaveId, userId }),
    reject: (leaveId: string, userId: string) => ipcRenderer.invoke('leave:reject', { leaveId, userId }),
    list: (opts: object) => ipcRenderer.invoke('leave:list', opts),
    getBalance: (employeeId: string, year: number) => ipcRenderer.invoke('leave:balance', { employeeId, year }),
    getAllBalances: (year: number) => ipcRenderer.invoke('leave:allBalances', { year })
  },

  // ── Settings
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (data: object) => ipcRenderer.invoke('settings:update', data),
    getDepartments: () => ipcRenderer.invoke('settings:getDepartments'),
    createDepartment: (data: object) => ipcRenderer.invoke('settings:createDepartment', data),
    getHolidays: (year: number) => ipcRenderer.invoke('settings:getHolidays', { year }),
    addHoliday: (data: object) => ipcRenderer.invoke('settings:addHoliday', data),
    deleteHoliday: (id: string) => ipcRenderer.invoke('settings:deleteHoliday', { id }),
    selectBackupPath: () => ipcRenderer.invoke('settings:selectBackupPath'),
    selectRestorePath: () => ipcRenderer.invoke('settings:selectRestorePath'),
    changeDbPassphrase: (newPassphrase: string) => ipcRenderer.invoke('settings:changeDbPassphrase', { newPassphrase })
  },

  // ── Backup
  backup: {
    create: (passphrase: string, outputPath: string) =>
      ipcRenderer.invoke('backup:create', { passphrase, outputPath }),
    restore: (backupPath: string, passphrase: string) =>
      ipcRenderer.invoke('backup:restore', { backupPath, passphrase }),
    verify: (backupPath: string, passphrase: string) =>
      ipcRenderer.invoke('backup:verify', { backupPath, passphrase })
  },

  // ── Gratuity
  gratuity: {
    calculate: (employeeId: string, endDate: string, type: string) =>
      ipcRenderer.invoke('gratuity:calculate', { employeeId, endDate, type }),
    getHistory: (employeeId: string) => ipcRenderer.invoke('gratuity:history', { employeeId })
  },

  // ── Companies / Branches (Multi-TRN)
  companies: {
    list: () => ipcRenderer.invoke('companies:list'),
    getById: (id: string) => ipcRenderer.invoke('companies:getById', { id }),
    create: (data: object) => ipcRenderer.invoke('companies:create', data),
    update: (id: string, data: object) => ipcRenderer.invoke('companies:update', { id, data })
  },

  // ── Commercial Licensing & Copyright
  license: {
    getDetails: () => ipcRenderer.invoke('license:getDetails'),
    activate: (licenseKey: string, licensedTo?: string) =>
      ipcRenderer.invoke('license:activate', { licenseKey, licensedTo })
  },

  // ── Shell utilities
  shell: {
    openPath: (filePath: string) => ipcRenderer.invoke('shell:openPath', { filePath }),
    showSaveDialog: (opts: object) => ipcRenderer.invoke('shell:showSaveDialog', opts),
    showOpenDialog: (opts: object) => ipcRenderer.invoke('shell:showOpenDialog', opts),
    openDownloadsFolder: () => ipcRenderer.invoke('system:openDownloadsFolder'),
    showItemInFolder: (filePath: string) => ipcRenderer.invoke('system:showItemInFolder', { filePath })
  }
}

contextBridge.exposeInMainWorld('api', api)
export type ApiType = typeof api
