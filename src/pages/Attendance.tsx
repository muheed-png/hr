import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Upload, CheckCircle, AlertCircle, Calendar, Plus, Edit2, Check, X, FileSpreadsheet, RefreshCw } from 'lucide-react'
import { useAuthStore } from '../store/authStore'
import dayjs from 'dayjs'

type Step = 'upload' | 'biometric_staging' | 'done'
type MainTab = 'monthly_totals' | 'biometric'

interface BiometricBucket {
  deviceId: string
  rawName: string
  mappedEmployee: { id: string; employeeCode: string; fullName: string; designation: string; companyId?: string } | null
  isUnmapped: boolean
  scheduledDays: number
  presentDays: number
  absentDays: number
  missingPunchCount: number
  regularHours: number
  overtimeHours: number
  totalWorkHours: number
  excusedSickLeaveDays?: number
  approvedOvertimeHours?: number
}

export default function AttendancePage() {
  const queryClient = useQueryClient()
  const { selectedCompanyId } = useAuthStore()
  const [activeTab, setActiveTab] = useState<MainTab>('monthly_totals')
  const [step, setStep] = useState<Step>('upload')
  const [filePath, setFilePath] = useState('')
  const [fileName, setFileName] = useState('')
  const [month, setMonth] = useState(dayjs().month() + 1)
  const [year, setYear] = useState(dayjs().year())
  const [companyId, setCompanyId] = useState(selectedCompanyId || 'ALL')
  const [parsing, setParsing] = useState(false)
  const [committing, setCommitting] = useState(false)
  const [downloadingTemplate, setDownloadingTemplate] = useState(false)
  const [uploadingExcel, setUploadingExcel] = useState(false)

  // Biometric Staging Data
  const [biometricSummary, setBiometricSummary] = useState<{
    totalEmployeesFound: number; unmappedCount: number; totalHoursProcessed: number
  } | null>(null)
  const [buckets, setBuckets] = useState<BiometricBucket[]>([])

  // Monthly Counts Modal State
  const [showSummaryModal, setShowSummaryModal] = useState(false)
  const [summaryForm, setSummaryForm] = useState({
    employeeId: '',
    month: dayjs().month() + 1,
    year: dayjs().year(),
    presentDays: 26,
    absentDays: 0,
    sickDays: 0,
    vacationDays: 0,
    holidayDays: 0,
    replacementDays: 0,
    weekoffDays: 4,
    totalOtNormal: 0,
    totalOtHoliday: 0,
    totalLateMinutes: 0,
    notes: ''
  })
  const [savingSummary, setSavingSummary] = useState(false)

  const { data: companies } = useQuery({
    queryKey: ['companies'],
    queryFn: async () => (await window.api.companies.list())?.data ?? []
  })

  const { data: allEmployees } = useQuery({
    queryKey: ['employees-all-list', companyId],
    queryFn: async () => {
      const res = await window.api.employees.list({ companyId: companyId !== 'ALL' ? companyId : undefined, limit: 10000 })
      return res?.data?.employees ?? []
    }
  })

  const { data: monthlySummary, refetch: refetchSummary } = useQuery({
    queryKey: ['attendance-summary-month', month, year, companyId],
    queryFn: async () => (await window.api.attendance.getMonthlySummary(month, year, companyId))?.data ?? []
  })

  const { data: importHistory } = useQuery({
    queryKey: ['attendance-imports'],
    queryFn: async () => (await window.api.attendance.listImports())?.data ?? []
  })

  async function handleDownloadSampleTemplate() {
    setDownloadingTemplate(true)
    try {
      const pathRes = await window.api.attendance.generateMonthlySummaryTemplate(month, year, companyId)
      const savePath = pathRes?.data ?? pathRes
      if (savePath) {
        alert(`✓ Sample Monthly Attendance Template generated successfully!\n\nFile saved at:\n${savePath}`)
      } else {
        alert('Failed to generate sample template.')
      }
    } catch (err) {
      alert(`Error generating template: ${String(err)}`)
    } finally {
      setDownloadingTemplate(false)
    }
  }

  async function handleUploadMonthlyTotalsExcel() {
    const resPath = await window.api.attendance.selectFile()
    const path = resPath?.data ?? resPath
    if (!path || typeof path !== 'string') return

    setUploadingExcel(true)
    try {
      const res = await window.api.attendance.importMonthlySummaryExcel(path, month, year)
      const data = res?.data ?? res
      if (data && data.importedCount !== undefined) {
        alert(`✓ Successfully imported monthly totals for ${data.importedCount} staff members!\n${data.errors > 0 ? `⚠️ ${data.errors} rows skipped.` : ''}`)
        queryClient.invalidateQueries({ queryKey: ['attendance-summary-month'] })
        queryClient.invalidateQueries({ queryKey: ['payroll'] })
        refetchSummary()
      } else {
        alert(`Import failed: ${res?.error || 'Unknown error'}`)
      }
    } catch (err) {
      alert(`Error importing file: ${String(err)}`)
    } finally {
      setUploadingExcel(false)
    }
  }

  async function handleSelectAndParseBiometric() {
    const resPath = await window.api.attendance.selectFile()
    const path = resPath?.data ?? resPath
    if (!path || typeof path !== 'string') return

    setFilePath(path)
    setFileName(path.split(/[\\/]/).pop() ?? path)
    setParsing(true)

    try {
      const res = await window.api.attendance.parseBiometricFile(path, companyId)
      if (res?.success) {
        setBiometricSummary(res.data.summary)
        setBuckets(res.data.buckets)
        setStep('biometric_staging')
      } else {
        alert(`Failed to parse biometric file: ${res?.error}`)
      }
    } catch (err) {
      alert(`Error parsing biometric file: ${String(err)}`)
    } finally {
      setParsing(false)
    }
  }

  async function handleLinkDevice(deviceId: string, employeeId: string) {
    if (!employeeId) return
    try {
      const res = await window.api.attendance.linkDevice(employeeId, deviceId)
      if (res?.success) {
        const emp = (allEmployees ?? []).find((e: { id: string }) => e.id === employeeId)
        setBuckets(prev => prev.map(b => {
          if (b.deviceId === deviceId && emp) {
            return {
              ...b,
              isUnmapped: false,
              mappedEmployee: {
                id: emp.id,
                employeeCode: emp.employeeCode,
                fullName: emp.fullName,
                designation: emp.designation
              }
            }
          }
          return b
        }))
        queryClient.invalidateQueries({ queryKey: ['employees'] })
      }
    } catch (err) {
      alert(`Failed to link device ID: ${String(err)}`)
    }
  }

  function handleUpdateAdjustment(deviceId: string, field: 'excusedSickLeaveDays' | 'approvedOvertimeHours', val: number) {
    setBuckets(prev => prev.map(b => b.deviceId === deviceId ? { ...b, [field]: val } : b))
  }

  async function handleCommitToPayroll() {
    const unmapped = buckets.filter(b => b.isUnmapped)
    if (unmapped.length > 0) {
      if (!confirm(`⚠️ You have ${unmapped.length} unmapped Device IDs. Unmapped employees will not be pushed to payroll. Continue?`)) return
    }

    setCommitting(true)
    try {
      const importId = await window.api.attendance.process({
        rows: buckets,
        mapping: { employeeId: 'deviceId', date: 'date', checkIn: 'checkIn', checkOut: 'checkOut' },
        periodMonth: month,
        periodYear: year,
        fileName,
        companyId
      })

      if (importId?.success) {
        setStep('done')
        queryClient.invalidateQueries({ queryKey: ['attendance-imports'] })
        queryClient.invalidateQueries({ queryKey: ['attendance-summary-month'] })
        queryClient.invalidateQueries({ queryKey: ['payroll'] })
      } else {
        alert(`Commit failed: ${importId?.error}`)
      }
    } catch (err) {
      alert(`Commit failed: ${String(err)}`)
    } finally {
      setCommitting(false)
    }
  }

  function handleOpenSummaryModal(existing?: any) {
    if (existing) {
      setSummaryForm({
        employeeId: existing.employee_id || existing.employeeId,
        month,
        year,
        presentDays: existing.present_days ?? 26,
        absentDays: existing.absent_days ?? 0,
        sickDays: existing.sick_days ?? 0,
        vacationDays: existing.vacation_days ?? 0,
        holidayDays: existing.holiday_days ?? 0,
        replacementDays: existing.replacement_days ?? 0,
        weekoffDays: existing.weekoff_days ?? 4,
        totalOtNormal: existing.total_ot_normal ?? 0,
        totalOtHoliday: existing.total_ot_holiday ?? 0,
        totalLateMinutes: existing.total_late_minutes ?? 0,
        notes: existing.notes || ''
      })
    } else {
      const firstEmpId = (allEmployees ?? [])[0]?.id || ''
      setSummaryForm({
        employeeId: firstEmpId,
        month,
        year,
        presentDays: 26,
        absentDays: 0,
        sickDays: 0,
        vacationDays: 0,
        holidayDays: 0,
        replacementDays: 0,
        weekoffDays: 4,
        totalOtNormal: 0,
        totalOtHoliday: 0,
        totalLateMinutes: 0,
        notes: ''
      })
    }
    setShowSummaryModal(true)
  }

  async function handleSaveMonthlySummary() {
    if (!summaryForm.employeeId) {
      alert('Employee is required.')
      return
    }
    setSavingSummary(true)
    try {
      const res = await window.api.attendance.saveMonthlySummaryCount(summaryForm)
      if (res?.success) {
        setShowSummaryModal(false)
        queryClient.invalidateQueries({ queryKey: ['attendance-summary-month'] })
        queryClient.invalidateQueries({ queryKey: ['payroll'] })
        refetchSummary()
      } else {
        alert(`Failed to save totals: ${res?.error}`)
      }
    } catch (err) {
      alert(`Error saving totals: ${String(err)}`)
    } finally {
      setSavingSummary(false)
    }
  }

  const months = Array.from({ length: 12 }, (_, i) => ({
    value: i + 1,
    label: dayjs().month(i).format('MMMM')
  }))

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Monthly Attendance & Leave Summary</div>
          <div className="page-subtitle">Manage monthly attendance total counts per employee & bulk Excel importer</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-secondary btn-sm" onClick={handleDownloadSampleTemplate} disabled={downloadingTemplate}>
            <Download size={14} /> Download Sample Excel Template
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleUploadMonthlyTotalsExcel} disabled={uploadingExcel}>
            <Upload size={14} /> {uploadingExcel ? 'Uploading…' : 'Upload Monthly Totals Sheet (.xlsx)'}
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => handleOpenSummaryModal()}>
            <Plus size={14} /> Add / Edit Staff Totals
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="tabs" style={{ marginBottom: 20 }}>
        <button
          className={`tab ${activeTab === 'monthly_totals' ? 'active' : ''}`}
          onClick={() => setActiveTab('monthly_totals')}
        >
          <FileSpreadsheet size={14} /> Monthly Total Counts (Manual & Excel)
        </button>
        <button
          className={`tab ${activeTab === 'biometric' ? 'active' : ''}`}
          onClick={() => setActiveTab('biometric')}
        >
          <Upload size={14} /> Biometric Daily Punch Importer
        </button>
      </div>

      {/* Tab 1: Monthly Total Counts (Manual & Excel Importer) */}
      {activeTab === 'monthly_totals' && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Monthly Attendance Summary Matrix</div>
              <div className="card-subtitle">{dayjs(`${year}-${String(month).padStart(2,'0')}-01`).format('MMMM YYYY')} Period</div>
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <select className="form-select" value={companyId} onChange={e => setCompanyId(e.target.value)} style={{ width: 180 }}>
                <option value="ALL">🏢 All Companies</option>
                {(companies ?? []).map((c: { id: string; code: string; companyName: string }) => (
                  <option key={c.id} value={c.id}>{c.code} — {c.companyName}</option>
                ))}
              </select>
              <select className="form-select" value={month} onChange={e => setMonth(parseInt(e.target.value))} style={{ width: 130 }}>
                {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
              <select className="form-select" value={year} onChange={e => setYear(parseInt(e.target.value))} style={{ width: 90 }}>
                {[year - 1, year, year + 1].map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </div>

          <div className="data-table-wrapper" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Staff Code & Name</th>
                  <th>Present</th>
                  <th>Absents</th>
                  <th>Sick Leave</th>
                  <th>Vacation</th>
                  <th>Holidays (PH)</th>
                  <th>Replacements</th>
                  <th>Weekoffs</th>
                  <th>Normal OT</th>
                  <th>Holiday OT</th>
                  <th>Late Mins</th>
                  <th>Source</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(monthlySummary ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={13}>
                      <div className="empty-state" style={{ padding: 40 }}>
                        <FileSpreadsheet size={36} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                        <div className="empty-state-title">No attendance totals for this month</div>
                        <div className="empty-state-desc">Click &quot;Download Sample Excel Template&quot; or &quot;Add / Edit Staff Totals&quot; to enter monthly counts.</div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  (monthlySummary ?? []).map((s: any) => (
                    <tr key={s.employee_id}>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{s.full_name}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{s.employee_code} · {s.designation}</div>
                      </td>
                      <td><span className="badge badge-success" style={{ fontWeight: 700 }}>🟢 {s.present_days ?? 0}</span></td>
                      <td><span className={s.absent_days > 0 ? 'badge badge-danger' : 'badge badge-muted'}>🔴 {s.absent_days ?? 0}</span></td>
                      <td><span className="badge badge-warning">🤒 {s.sick_days ?? 0}</span></td>
                      <td><span className="badge badge-primary">🌴 {s.vacation_days ?? 0}</span></td>
                      <td><span className="badge badge-info">🟡 {s.holiday_days ?? 0}</span></td>
                      <td><span className="badge badge-info">🔄 {s.replacement_days ?? 0}</span></td>
                      <td><span className="badge badge-muted">☕ {s.weekoff_days ?? 0}</span></td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{s.total_ot_normal ?? 0} h</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--status-danger)' }}>{s.total_ot_holiday ?? 0} h</td>
                      <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--status-warning)' }}>{s.total_late_minutes ?? 0} m</td>
                      <td>
                        {s.is_manual_summary ? (
                          <span className="badge badge-success" style={{ fontSize: 10 }}>📝 Direct Entry / Excel</span>
                        ) : (
                          <span className="badge badge-muted" style={{ fontSize: 10 }}>📁 Biometric Engine</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => handleOpenSummaryModal(s)}>
                          <Edit2 size={12} /> Edit Totals
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Biometric File Import Engine */}
      {activeTab === 'biometric' && (
        <div style={{ display: 'grid', gridTemplateColumns: step === 'biometric_staging' ? '1fr' : '1fr 340px', gap: 24, alignItems: 'start' }}>
          <div>
            {step === 'upload' && (
              <div className="card">
                <div className="card-header">
                  <div className="card-title">
                    <Upload size={16} style={{ display: 'inline', marginRight: 8 }} />
                    Step 1: Upload Biometric Daily Punch Sheet
                  </div>
                </div>
                <div className="card-body">
                  <div className="form-grid form-grid-3" style={{ marginBottom: 20 }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label required">Target Company / Branch</label>
                      <select className="form-select" value={companyId} onChange={e => setCompanyId(e.target.value)}>
                        <option value="ALL">🏢 All Companies / Branches</option>
                        {(companies ?? []).map((c: { id: string; code: string; companyName: string }) => (
                          <option key={c.id} value={c.id}>{c.code} — {c.companyName}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label required">Period Month</label>
                      <select className="form-select" value={month} onChange={e => setMonth(parseInt(e.target.value))}>
                        {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                      </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label required">Period Year</label>
                      <select className="form-select" value={year} onChange={e => setYear(parseInt(e.target.value))}>
                        {[year - 1, year, year + 1].map(y => <option key={y} value={y}>{y}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="dropzone" onClick={handleSelectAndParseBiometric} style={{ cursor: 'pointer', padding: 50 }}>
                    {parsing ? (
                      <div>
                        <div className="spinner" style={{ width: 36, height: 36, margin: '0 auto 12px' }} />
                        <div style={{ fontWeight: 600 }}>Parsing Biometric Header Blocks & Daily Logs…</div>
                      </div>
                    ) : (
                      <div>
                        <Upload size={40} style={{ color: 'var(--brand-primary)', marginBottom: 12 }} />
                        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Select Biometric Attendance Sheet (.xlsx / .csv)</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          Natively parses Summary Headers &quot;&lt;Full Name&gt; (&lt;Device_ID&gt; : &lt;Group&gt; )&quot; &amp; Daily Punches
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {step === 'biometric_staging' && (
              <div className="card">
                <div className="card-header">
                  <div>
                    <div className="card-title">Biometric Attendance Staging Review</div>
                    <div className="card-subtitle">
                      {dayjs(`${year}-${String(month).padStart(2,'0')}-01`).format('MMMM YYYY')} · {fileName}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => { setStep('upload'); setBuckets([]) }}>
                      ← Cancel & Re-upload
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={handleCommitToPayroll} disabled={committing}>
                      {committing ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Committing…</> : <><Check size={14} /> Commit to Payroll Engine</>}
                    </button>
                  </div>
                </div>

                <div style={{ padding: '16px 24px', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)', display: 'flex', gap: 24 }}>
                  <div style={{ background: 'var(--bg-surface)', padding: '12px 20px', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--brand-primary)' }}>{biometricSummary?.totalEmployeesFound}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Employees Found</div>
                  </div>
                  <div style={{ background: 'var(--bg-surface)', padding: '12px 20px', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--status-success)' }}>{biometricSummary?.totalHoursProcessed} hrs</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Hours Worked</div>
                  </div>
                  {biometricSummary && biometricSummary.unmappedCount > 0 && (
                    <div style={{ background: 'var(--status-warning-bg)', padding: '12px 20px', borderRadius: 10, border: '1px solid var(--status-warning)' }}>
                      <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--status-warning)' }}>{biometricSummary.unmappedCount}</div>
                      <div style={{ fontSize: 11, color: 'var(--status-warning)' }}>Unmapped Device IDs</div>
                    </div>
                  )}
                </div>

                <div className="data-table-wrapper" style={{ border: 'none' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Device ID</th>
                        <th>Biometric Sheet Name</th>
                        <th>Matched Staff Profile</th>
                        <th>Present / Worked</th>
                        <th>Full Absences</th>
                        <th>Missing Punches</th>
                        <th>Total Hours Worked</th>
                        <th>Overtime Hours</th>
                        <th>Excused Sick Days</th>
                        <th>Approved OT (Hrs)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {buckets.map(b => (
                        <tr key={b.deviceId}>
                          <td><span className="badge badge-info font-mono">ID: {b.deviceId}</span></td>
                          <td style={{ fontWeight: 600 }}>{b.rawName}</td>
                          <td>
                            {b.mappedEmployee ? (
                              <div>
                                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--status-success)' }}>{b.mappedEmployee.fullName}</div>
                                <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{b.mappedEmployee.employeeCode} · {b.mappedEmployee.designation}</div>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span className="badge badge-warning" style={{ fontSize: 10 }}>Unmapped ID</span>
                                <select
                                  className="form-select" style={{ fontSize: 11, padding: '2px 6px', maxWidth: 180 }}
                                  onChange={e => handleLinkDevice(b.deviceId, e.target.value)}
                                >
                                  <option value="">Link to Staff Profile…</option>
                                  {(allEmployees ?? []).map((e: { id: string; fullName: string; employeeCode: string }) => (
                                    <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </td>
                          <td><span className="badge badge-success">{b.presentDays} days</span></td>
                          <td><span className={b.absentDays > 0 ? 'badge badge-danger' : 'badge badge-muted'}>{b.absentDays} days</span></td>
                          <td>
                            {b.missingPunchCount > 0 ? (
                              <span className="badge badge-warning"><AlertCircle size={10} style={{ marginRight: 2 }} /> {b.missingPunchCount} incidents</span>
                            ) : <span className="badge badge-muted">0</span>}
                          </td>
                          <td style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{b.totalWorkHours.toFixed(2)} h</td>
                          <td style={{ fontWeight: 600, color: 'var(--status-orange)', fontFamily: 'var(--font-mono)' }}>{b.overtimeHours.toFixed(2)} h</td>
                          <td>
                            <input
                              type="number" className="form-input" style={{ width: 65, padding: '2px 6px', fontSize: 12, textAlign: 'center' }}
                              value={b.excusedSickLeaveDays ?? 0} min={0} max={30}
                              onChange={e => handleUpdateAdjustment(b.deviceId, 'excusedSickLeaveDays', parseFloat(e.target.value) || 0)}
                            />
                          </td>
                          <td>
                            <input
                              type="number" className="form-input" style={{ width: 75, padding: '2px 6px', fontSize: 12, textAlign: 'center' }}
                              value={b.approvedOvertimeHours ?? b.overtimeHours} min={0} step={0.5}
                              onChange={e => handleUpdateAdjustment(b.deviceId, 'approvedOvertimeHours', parseFloat(e.target.value) || 0)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {step === 'done' && (
              <div className="card">
                <div className="card-body" style={{ textAlign: 'center', padding: 60 }}>
                  <CheckCircle size={54} color="var(--status-success)" style={{ marginBottom: 16 }} />
                  <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 8 }}>Attendance Committed to Payroll Engine!</h2>
                  <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 24 }}>
                    Biometric attendance totals have been stored and applied to monthly payroll calculation.
                  </p>
                  <button className="btn btn-primary" onClick={() => { setStep('upload'); setBuckets([]) }}>
                    Process Next Sheet
                  </button>
                </div>
              </div>
            )}
          </div>

          {step !== 'biometric_staging' && (
            <div className="card">
              <div className="card-header">
                <div className="card-title"><Calendar size={14} style={{ display: 'inline', marginRight: 8 }} /> Import History</div>
              </div>
              <div style={{ maxHeight: 500, overflowY: 'auto' }}>
                {(importHistory ?? []).slice(0, 20).map((imp: any) => (
                  <div key={imp.id} style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{dayjs(`${imp.period_year ?? imp.periodYear}-${String(imp.period_month ?? imp.periodMonth).padStart(2,'0')}-01`).format('MMMM YYYY')}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{imp.file_name ?? imp.fileName}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edit / Add Monthly Totals Modal */}
      {showSummaryModal && (
        <div className="modal-overlay">
          <div className="modal modal-md">
            <div className="modal-header">
              <div>
                <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Edit2 size={18} color="var(--brand-primary)" /> Edit Monthly Total Counts
                </div>
                <div className="modal-subtitle">
                  {dayjs(`${year}-${String(month).padStart(2,'0')}-01`).format('MMMM YYYY')} Attendance Totals for Payroll
                </div>
              </div>
              <button className="btn-icon" onClick={() => setShowSummaryModal(false)}><X size={18} /></button>
            </div>

            <div className="modal-body">
              <div className="form-group">
                <label className="form-label required">Employee</label>
                <select
                  className="form-select"
                  value={summaryForm.employeeId}
                  onChange={e => setSummaryForm(f => ({ ...f, employeeId: e.target.value }))}
                >
                  <option value="">Select Employee…</option>
                  {(allEmployees ?? []).map((e: { id: string; fullName: string; employeeCode: string; designation: string }) => (
                    <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode}) — {e.designation}</option>
                  ))}
                </select>
              </div>

              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label className="form-label required">🟢 Present Days</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.presentDays}
                    onChange={e => setSummaryForm(f => ({ ...f, presentDays: parseFloat(e.target.value) || 0 }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label required">🔴 Absent Days</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.absentDays}
                    onChange={e => setSummaryForm(f => ({ ...f, absentDays: parseFloat(e.target.value) || 0 }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">🤒 Sick Days</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.sickDays}
                    onChange={e => setSummaryForm(f => ({ ...f, sickDays: parseFloat(e.target.value) || 0 }))}
                  />
                </div>
              </div>

              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label className="form-label">🌴 Vacation Days</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.vacationDays}
                    onChange={e => setSummaryForm(f => ({ ...f, vacationDays: parseFloat(e.target.value) || 0 }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">🟡 Public Holiday Days</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.holidayDays}
                    onChange={e => setSummaryForm(f => ({ ...f, holidayDays: parseFloat(e.target.value) || 0 }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">🔄 Replacement Days</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.replacementDays}
                    onChange={e => setSummaryForm(f => ({ ...f, replacementDays: parseFloat(e.target.value) || 0 }))}
                  />
                </div>
              </div>

              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label className="form-label">☕ Weekoff / Weekend Days</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.weekoffDays}
                    onChange={e => setSummaryForm(f => ({ ...f, weekoffDays: parseFloat(e.target.value) || 0 }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Normal OT (Hours)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.totalOtNormal}
                    onChange={e => setSummaryForm(f => ({ ...f, totalOtNormal: parseFloat(e.target.value) || 0 }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Holiday OT (Hours)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="form-input font-mono"
                    value={summaryForm.totalOtHoliday}
                    onChange={e => setSummaryForm(f => ({ ...f, totalOtHoliday: parseFloat(e.target.value) || 0 }))}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Late Minutes</label>
                <input
                  type="number"
                  className="form-input font-mono"
                  value={summaryForm.totalLateMinutes}
                  onChange={e => setSummaryForm(f => ({ ...f, totalLateMinutes: parseInt(e.target.value) || 0 }))}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea
                  className="form-textarea"
                  rows={2}
                  placeholder="e.g. Monthly summary confirmed by HR Manager…"
                  value={summaryForm.notes}
                  onChange={e => setSummaryForm(f => ({ ...f, notes: e.target.value }))}
                />
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowSummaryModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSaveMonthlySummary} disabled={savingSummary}>
                {savingSummary ? 'Saving…' : 'Save Monthly Totals'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
