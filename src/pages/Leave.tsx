import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, CheckCircle, XCircle, Clock, CalendarDays } from 'lucide-react'
import dayjs from 'dayjs'
import { useAuthStore } from '../store/authStore'

export default function LeavePage() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const [showForm, setShowForm] = useState(false)
  const [statusFilter, setStatusFilter] = useState('PENDING')
  const [year] = useState(dayjs().year())

  const { data: leaveRequests, isLoading } = useQuery({
    queryKey: ['leave-requests', statusFilter],
    queryFn: async () => (await window.api.leave.list({ status: statusFilter === 'ALL' ? undefined : statusFilter }))?.data ?? []
  })

  const { data: balances } = useQuery({
    queryKey: ['leave-balances', year],
    queryFn: async () => (await window.api.leave.getAllBalances(year))?.data ?? []
  })

  async function handleApprove(id: string) {
    await window.api.leave.approve(id, user?.userId ?? '')
    queryClient.invalidateQueries({ queryKey: ['leave-requests'] })
  }

  async function handleReject(id: string) {
    await window.api.leave.reject(id, user?.userId ?? '')
    queryClient.invalidateQueries({ queryKey: ['leave-requests'] })
  }

  const STATUS_BADGES: Record<string, string> = {
    PENDING: 'badge-warning',
    APPROVED: 'badge-success',
    REJECTED: 'badge-danger',
    CANCELLED: 'badge-muted'
  }

  const TYPE_COLORS: Record<string, string> = {
    ANNUAL: 'var(--brand-primary)',
    SICK: 'var(--status-orange)',
    EMERGENCY: 'var(--status-danger)',
    MATERNITY: '#EC4899',
    PATERNITY: '#8B5CF6',
    UNPAID: 'var(--text-muted)',
    COMPENSATORY: 'var(--status-info)'
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Leave Management</div>
          <div className="page-subtitle">UAE Law — Annual leave accrual and sick leave policy</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowForm(true)}>
          <Plus size={14} /> Request Leave
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 24, alignItems: 'start' }}>
        {/* Leave Requests Table */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">Leave Requests</div>
            <div style={{ display: 'flex', gap: 4 }}>
              {['PENDING', 'APPROVED', 'ALL'].map(s => (
                <button key={s} className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setStatusFilter(s)}>{s}</button>
              ))}
            </div>
          </div>

          <div className="data-table-wrapper" style={{ border: 'none', borderRadius: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Type</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Days</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={7}><div className="empty-state"><div className="spinner" /></div></td></tr>
                ) : (leaveRequests ?? []).length === 0 ? (
                  <tr><td colSpan={7}>
                    <div className="empty-state" style={{ padding: 32 }}>
                      <CalendarDays size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
                      <div className="empty-state-title">No leave requests</div>
                    </div>
                  </td></tr>
                ) : (
                  (leaveRequests ?? []).map((req: {
                    id: string; employee_id?: string; employeeId?: string;
                    leave_type?: string; leaveType?: string;
                    start_date?: string; startDate?: string;
                    end_date?: string; endDate?: string;
                    total_days?: number; totalDays?: number;
                    status: string; reason?: string
                  }) => {
                    const leaveType = req.leave_type ?? req.leaveType ?? ''
                    const startDate = req.start_date ?? req.startDate ?? ''
                    const endDate = req.end_date ?? req.endDate ?? ''
                    const totalDays = req.total_days ?? req.totalDays ?? 0

                    return (
                      <tr key={req.id}>
                        <td>
                          <div className="primary" style={{ fontSize: 12 }}>{req.employee_id ?? req.employeeId}</div>
                          {req.reason && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{req.reason}</div>}
                        </td>
                        <td>
                          <span style={{
                            display: 'inline-block', padding: '2px 8px', borderRadius: 99,
                            fontSize: 11, fontWeight: 600,
                            background: `${TYPE_COLORS[leaveType]}22`,
                            color: TYPE_COLORS[leaveType]
                          }}>
                            {leaveType}
                          </span>
                        </td>
                        <td style={{ fontSize: 12, fontFamily: 'var(--font-mono)' }}>{dayjs(startDate).format('DD MMM YYYY')}</td>
                        <td style={{ fontSize: 12, fontFamily: 'var(--font-mono)' }}>{dayjs(endDate).format('DD MMM YYYY')}</td>
                        <td style={{ fontSize: 13, fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{totalDays}</td>
                        <td><span className={`badge ${STATUS_BADGES[req.status]}`}>{req.status}</span></td>
                        <td>
                          {req.status === 'PENDING' && (
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button className="btn-icon" style={{ color: 'var(--status-success)' }}
                                title="Approve" onClick={() => handleApprove(req.id)}>
                                <CheckCircle size={15} />
                              </button>
                              <button className="btn-icon" style={{ color: 'var(--status-danger)' }}
                                title="Reject" onClick={() => handleReject(req.id)}>
                                <XCircle size={15} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Leave Balances Sidebar */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">Leave Balances {year}</div>
          </div>
          <div style={{ maxHeight: 600, overflowY: 'auto' }}>
            {(balances ?? []).length === 0 ? (
              <div className="empty-state" style={{ padding: 32 }}>
                <div className="empty-state-title">No balances tracked</div>
              </div>
            ) : (
              (balances ?? []).map((bal: {
                id: string; employee_id?: string; employeeId?: string;
                accrued: number; taken: number; closing_balance?: number; closingBalance?: number
              }) => {
                const balance = bal.closing_balance ?? bal.closingBalance ?? 0
                const pct = bal.accrued > 0 ? (bal.taken / bal.accrued) * 100 : 0

                return (
                  <div key={bal.id} style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{bal.employee_id ?? bal.employeeId}</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: balance > 0 ? 'var(--status-success)' : 'var(--status-danger)' }}>
                        {balance.toFixed(1)}d left
                      </div>
                    </div>
                    <div style={{ background: 'var(--bg-elevated)', borderRadius: 4, height: 4, overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', width: `${Math.min(pct, 100)}%`,
                        background: pct > 80 ? 'var(--status-danger)' : 'var(--brand-primary)',
                        borderRadius: 4, transition: 'width 0.3s'
                      }} />
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                      {bal.taken.toFixed(1)} taken / {bal.accrued.toFixed(1)} accrued
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Leave Request Form Modal */}
      {showForm && (
        <LeaveRequestForm
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false)
            queryClient.invalidateQueries({ queryKey: ['leave-requests'] })
          }}
        />
      )}
    </div>
  )
}

function LeaveRequestForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { data: employees } = useQuery({
    queryKey: ['employees', '', '', 'ACTIVE'],
    queryFn: async () => (await window.api.employees.list({ status: 'ACTIVE', limit: 500 }))?.data?.employees ?? []
  })

  const [empId, setEmpId] = useState('')
  const [leaveType, setLeaveType] = useState('ANNUAL')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!empId || !startDate || !endDate) { alert('All required fields must be filled.'); return }
    setSaving(true)
    try {
      await window.api.leave.submit({ employeeId: empId, leaveType, startDate, endDate, reason })
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal modal-sm">
        <div className="modal-header">
          <div className="modal-title">New Leave Request</div>
          <button className="btn-icon" onClick={onClose}><span>✕</span></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label className="form-label required">Employee</label>
            <select className="form-select" value={empId} onChange={e => setEmpId(e.target.value)}>
              <option value="">Select employee…</option>
              {(employees ?? []).map((e: { id: string; fullName: string; employeeCode: string }) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label required">Leave Type</label>
            <select className="form-select" value={leaveType} onChange={e => setLeaveType(e.target.value)}>
              <option value="ANNUAL">Annual Leave</option>
              <option value="SICK">Sick Leave</option>
              <option value="EMERGENCY">Emergency Leave</option>
              <option value="MATERNITY">Maternity Leave</option>
              <option value="PATERNITY">Paternity Leave</option>
              <option value="UNPAID">Unpaid Leave</option>
              <option value="COMPENSATORY">Compensatory Leave</option>
            </select>
          </div>
          <div className="form-grid form-grid-2">
            <div className="form-group">
              <label className="form-label required">From</label>
              <input className="form-input" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label required">To</label>
              <input className="form-input" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Reason</label>
            <textarea className="form-textarea" value={reason} onChange={e => setReason(e.target.value)} rows={2} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Submitting…' : 'Submit Request'}
          </button>
        </div>
      </div>
    </div>
  )
}
