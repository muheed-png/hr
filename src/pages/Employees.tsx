import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Download, Upload, FileSpreadsheet, Edit2, Eye, Building2, CheckCircle, AlertCircle, X } from 'lucide-react'
import dayjs from 'dayjs'
import EmployeeForm from '../components/employees/EmployeeForm'
import EmployeeProfile from '../components/employees/EmployeeProfile'

type FilterStatus = 'ALL' | 'ACTIVE' | 'PROBATION' | 'ON_LEAVE'

const STATUS_BADGES: Record<string, string> = {
  ACTIVE: 'badge-success',
  PROBATION: 'badge-warning',
  ON_LEAVE: 'badge-info',
  RESIGNED: 'badge-muted',
  TERMINATED: 'badge-danger'
}

export default function EmployeesPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('ACTIVE')
  const [showForm, setShowForm] = useState(false)
  const [viewEmployee, setViewEmployee] = useState<string | null>(null)
  const [editEmployee, setEditEmployee] = useState<string | null>(null)
  const [showImportModal, setShowImportModal] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{
    importedCount: number; skippedCount: number; errorCount: number; errors: string[]
  } | null>(null)
  const [page, setPage] = useState(0)
  const PAGE_SIZE = 50

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => {
      const res = await window.api.settings.getDepartments()
      return res?.data ?? []
    }
  })

  const { data, isLoading } = useQuery({
    queryKey: ['employees', search, deptFilter, statusFilter, page],
    queryFn: async () => {
      const res = await window.api.employees.list({
        search: search || undefined,
        departmentId: deptFilter || undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE
      })
      return res?.data ?? { employees: [], total: 0 }
    }
  })

  const employees = data?.employees ?? []
  const total = data?.total ?? 0

  async function handleExportExcel() {
    try {
      const res = await window.api.employees.exportExcel()
      if (res?.success) {
        alert(`Staff Register exported successfully to:\n${res.data}`)
      } else {
        alert(`Export failed: ${res?.error}`)
      }
    } catch (err) {
      alert(`Export failed: ${String(err)}`)
    }
  }

  async function handleDownloadTemplate() {
    try {
      const res = await window.api.employees.downloadTemplate()
      if (res?.success) {
        alert(`Import Template saved to:\n${res.data}`)
      } else {
        alert(`Failed to download template: ${res?.error}`)
      }
    } catch (err) {
      alert(`Download failed: ${String(err)}`)
    }
  }

  async function handleSelectAndImport() {
    const resFile = await window.api.employees.selectImportFile()
    const filePath = resFile?.data ?? resFile
    if (!filePath || typeof filePath !== 'string') return

    setImporting(true)
    try {
      const res = await window.api.employees.importExcel(filePath)
      if (res?.success) {
        setImportResult(res.data)
        queryClient.invalidateQueries({ queryKey: ['employees'] })
        queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      } else {
        alert(`Import failed: ${res?.error}`)
      }
    } catch (err) {
      alert(`Import failed: ${String(err)}`)
    } finally {
      setImporting(false)
    }
  }

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div>
          <div className="page-title">Staff Register</div>
          <div className="page-subtitle">{total} total records</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary btn-sm" onClick={handleDownloadTemplate} title="Download Sample Excel Template">
            <FileSpreadsheet size={14} /> Sample Template
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowImportModal(true)} title="Bulk Upload Staff via Excel">
            <Upload size={14} /> Import Staff
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleExportExcel} title="Export Master Staff Register to Excel">
            <Download size={14} /> Export Excel
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setShowForm(true)}>
            <Plus size={14} /> Add Employee
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
        <div style={{ padding: '12px 20px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div className="search-bar">
            <Search size={14} className="search-bar-icon" />
            <input
              className="form-input search-bar"
              placeholder="Search name, code, Emirates ID…"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(0) }}
              style={{ paddingLeft: 34, minWidth: 260 }}
            />
          </div>

          <select className="form-select" style={{ width: 200 }}
            value={deptFilter} onChange={e => { setDeptFilter(e.target.value); setPage(0) }}>
            <option value="">All Departments</option>
            {(departments ?? []).map((d: { id: string; name: string }) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <div style={{ display: 'flex', gap: 4 }}>
            {(['ALL', 'ACTIVE', 'PROBATION', 'ON_LEAVE'] as FilterStatus[]).map(s => (
              <button key={s} className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => { setStatusFilter(s); setPage(0) }}>
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card">
        <div className="data-table-wrapper" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Department / Designation</th>
                <th>Contract</th>
                <th>Joining Date</th>
                <th>Salary (AED)</th>
                <th>Emirates ID Expiry</th>
                <th>Visa Expiry</th>
                <th>License Expiry</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={10}>
                  <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
                    <div className="spinner" style={{ width: 28, height: 28 }} />
                  </div>
                </td></tr>
              ) : employees.length === 0 ? (
                <tr><td colSpan={10}>
                  <div className="empty-state">
                    <div className="empty-state-icon"><Building2 size={40} /></div>
                    <div className="empty-state-title">No employees found</div>
                    <div className="empty-state-desc">Try adjusting your search or import staff using the Excel template.</div>
                  </div>
                </td></tr>
              ) : (
                employees.map((emp: {
                  id: string; employeeCode: string; fullName: string; nationality: string;
                  department?: { name: string }; designation: string; contractType: string;
                  dateOfJoining: string; salary?: { basicSalary: number; grossSalary: number };
                  emiratesIdExpiry?: string; visaExpiry?: string; licenseExpiry?: string;
                  employmentStatus: string
                }) => (
                  <tr key={emp.id}>
                    <td>
                      <div className="primary" style={{ fontWeight: 600 }}>{emp.fullName}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1, fontFamily: 'var(--font-mono)' }}>
                        {emp.employeeCode} · {emp.nationality}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: 12 }}>{emp.department?.name ?? '—'}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{emp.designation}</div>
                    </td>
                    <td><span className="badge badge-info">{emp.contractType}</span></td>
                    <td style={{ fontSize: 12, fontFamily: 'var(--font-mono)' }}>
                      {dayjs(emp.dateOfJoining).format('DD MMM YYYY')}
                    </td>
                    <td>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--status-success)' }}>
                        {emp.salary?.basicSalary?.toLocaleString() ?? '—'}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        Gross: {emp.salary?.grossSalary?.toLocaleString() ?? '—'}
                      </div>
                    </td>
                    <ExpiryCell date={emp.emiratesIdExpiry} />
                    <ExpiryCell date={emp.visaExpiry} />
                    <ExpiryCell date={emp.licenseExpiry} />
                    <td>
                      <span className={`badge ${STATUS_BADGES[emp.employmentStatus] ?? 'badge-muted'}`}>
                        {emp.employmentStatus}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                        <button className="btn-icon" title="View Profile" onClick={() => setViewEmployee(emp.id)}>
                          <Eye size={14} />
                        </button>
                        <button className="btn-icon" title="Edit" onClick={() => setEditEmployee(emp.id)}>
                          <Edit2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {total > PAGE_SIZE && (
          <div style={{
            padding: '12px 20px', borderTop: '1px solid var(--border-subtle)',
            display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: 'var(--text-muted)'
          }}>
            <span>Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}</span>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>← Prev</button>
              <button className="btn btn-secondary btn-sm" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(p => p + 1)}>Next →</button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {showForm && (
        <EmployeeForm
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false)
            queryClient.invalidateQueries({ queryKey: ['employees'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
          }}
        />
      )}

      {viewEmployee && (
        <EmployeeProfile
          employeeId={viewEmployee}
          onClose={() => setViewEmployee(null)}
          onEdit={() => { setEditEmployee(viewEmployee); setViewEmployee(null) }}
        />
      )}

      {editEmployee && (
        <EmployeeForm
          employeeId={editEmployee}
          onClose={() => setEditEmployee(null)}
          onSaved={() => {
            setEditEmployee(null)
            queryClient.invalidateQueries({ queryKey: ['employees'] })
          }}
        />
      )}

      {/* Bulk Import Modal */}
      {showImportModal && (
        <div className="modal-overlay">
          <div className="modal modal-md">
            <div className="modal-header">
              <div className="modal-title">Bulk Import Staff via Excel</div>
              <button className="btn-icon" onClick={() => { setShowImportModal(false); setImportResult(null) }}>
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {!importResult ? (
                <div>
                  <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 16 }}>
                    Upload an Excel (`.xlsx`) or CSV file to bulk import staff members and salary details into the system.
                  </p>

                  <div className="alert alert-info" style={{ marginBottom: 20 }}>
                    <FileSpreadsheet size={16} />
                    <div>
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>Need the correct format?</div>
                      <div style={{ fontSize: 12 }}>
                        Download our pre-formatted sample Excel template with guidelines and sample records.
                      </div>
                      <button className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={handleDownloadTemplate}>
                        <Download size={12} /> Download Sample Template (.xlsx)
                      </button>
                    </div>
                  </div>

                  <div className="dropzone" onClick={handleSelectAndImport} style={{ padding: 40 }}>
                    {importing ? (
                      <div>
                        <div className="spinner" style={{ width: 32, height: 32, margin: '0 auto 12px' }} />
                        <div style={{ fontWeight: 600 }}>Importing staff records…</div>
                      </div>
                    ) : (
                      <div>
                        <Upload size={36} color="var(--brand-primary)" style={{ marginBottom: 12 }} />
                        <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>Select Staff Excel File</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Click to browse `.xlsx` or `.csv` file</div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '16px 0' }}>
                  <CheckCircle size={48} color="var(--status-success)" style={{ marginBottom: 12 }} />
                  <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Import Processed</h3>
                  
                  <div style={{ display: 'flex', gap: 16, justifyContent: 'center', margin: '20px 0' }}>
                    <div style={{ background: 'var(--status-success-bg)', borderRadius: 12, padding: '16px 24px' }}>
                      <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--status-success)' }}>{importResult.importedCount}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Imported</div>
                    </div>
                    {importResult.skippedCount > 0 && (
                      <div style={{ background: 'var(--bg-elevated)', borderRadius: 12, padding: '16px 24px' }}>
                        <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-secondary)' }}>{importResult.skippedCount}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Skipped (Duplicates)</div>
                      </div>
                    )}
                    {importResult.errorCount > 0 && (
                      <div style={{ background: 'var(--status-danger-bg)', borderRadius: 12, padding: '16px 24px' }}>
                        <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--status-danger)' }}>{importResult.errorCount}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Errors</div>
                      </div>
                    )}
                  </div>

                  {importResult.errors.length > 0 && (
                    <div style={{
                      background: 'var(--bg-elevated)', borderRadius: 8, padding: 12,
                      textAlign: 'left', maxHeight: 180, overflowY: 'auto', fontSize: 11,
                      fontFamily: 'var(--font-mono)', border: '1px solid var(--border-subtle)'
                    }}>
                      <div style={{ fontWeight: 600, color: 'var(--status-warning)', marginBottom: 6 }}>Validation Log:</div>
                      {importResult.errors.map((err, idx) => (
                        <div key={idx} style={{ marginBottom: 2, color: 'var(--text-secondary)' }}>{err}</div>
                      ))}
                    </div>
                  )}

                  <button className="btn btn-primary" style={{ marginTop: 20 }}
                    onClick={() => { setShowImportModal(false); setImportResult(null) }}>
                    Done
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ExpiryCell({ date }: { date?: string | null }) {
  if (!date) return <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</td>

  const days = dayjs(date).diff(dayjs(), 'day')
  let color = 'var(--text-muted)'
  if (days < 0) color = 'var(--status-danger)'
  else if (days <= 30) color = 'var(--status-danger)'
  else if (days <= 60) color = 'var(--status-warning)'
  else if (days <= 90) color = 'var(--status-orange)'

  return (
    <td>
      <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color }}>
        {dayjs(date).format('DD MMM YY')}
      </div>
      <div style={{ fontSize: 10, color }}>
        {days < 0 ? `${Math.abs(days)}d overdue` : `${days}d left`}
      </div>
    </td>
  )
}
