import { useQuery } from '@tanstack/react-query'
import {
  Users, AlertTriangle, DollarSign, Clock, TrendingUp,
  FileWarning, CalendarClock, Activity, ArrowRight
} from 'lucide-react'
import dayjs from 'dayjs'
import { useNavigate } from 'react-router-dom'

const EXPIRY_STATUS_CONFIG = {
  EXPIRED:  { cls: 'badge-expired',  label: 'Expired',      dotColor: '#EF4444' },
  CRITICAL: { cls: 'badge-critical', label: 'Critical',     dotColor: '#EF4444' },
  WARNING:  { cls: 'badge-warning2', label: 'Expiring Soon', dotColor: '#F59E0B' },
  CAUTION:  { cls: 'badge-caution',  label: 'Caution',      dotColor: '#F97316' },
}

export default function DashboardPage() {
  const navigate = useNavigate()

  const { data: statsData } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      const res = await window.api.employees.getDashboardStats()
      return res?.data
    }
  })

  const { data: alerts } = useQuery({
    queryKey: ['expiry-alerts'],
    queryFn: async () => {
      const res = await window.api.employees.getExpiryAlerts()
      return res?.data ?? []
    }
  })

  const { data: payrollRuns } = useQuery({
    queryKey: ['payroll-runs'],
    queryFn: async () => {
      const res = await window.api.payroll.listRuns()
      return res?.data ?? []
    }
  })

  const latestRun = payrollRuns?.[0]
  const criticalAlerts = (alerts ?? []).filter((a: { status: string }) =>
    a.status === 'EXPIRED' || a.status === 'CRITICAL'
  )
  const allAlerts = (alerts ?? []).filter((a: { status: string }) => a.status !== 'OK' && a.status !== 'NA')

  const stats = [
    {
      label: 'Active Employees',
      value: statsData?.activeEmployees ?? '—',
      icon: Users,
      color: '#3B82F6',
      colorSubtle: 'rgba(59,130,246,0.12)',
      trend: 'Current headcount'
    },
    {
      label: 'Expiry Alerts',
      value: allAlerts.length,
      icon: AlertTriangle,
      color: '#EF4444',
      colorSubtle: 'rgba(239,68,68,0.12)',
      trend: `${criticalAlerts.length} critical / expired`
    },
    {
      label: 'Last Payroll',
      value: latestRun ? `AED ${(latestRun.total_net ?? latestRun.totalNet ?? 0).toLocaleString('en-AE', { minimumFractionDigits: 0 })}` : '—',
      icon: DollarSign,
      color: '#10B981',
      colorSubtle: 'rgba(16,185,129,0.12)',
      trend: latestRun
        ? `${dayjs(`${latestRun.period_year ?? latestRun.periodYear}-${String(latestRun.period_month ?? latestRun.periodMonth).padStart(2,'0')}-01`).format('MMMM YYYY')}`
        : 'No payroll run yet'
    },
    {
      label: 'On Leave Today',
      value: statsData?.onLeave ?? 0,
      icon: CalendarClock,
      color: '#F59E0B',
      colorSubtle: 'rgba(245,158,11,0.12)',
      trend: 'Currently on leave'
    }
  ]

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Dashboard</div>
          <div className="page-subtitle">
            {dayjs().format('dddd, D MMMM YYYY')} · Welcome back
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/payroll')}>
          <Activity size={15} /> Run Payroll
        </button>
      </div>

      {/* Stats Cards */}
      <div className="stats-grid">
        {stats.map((s) => (
          <div key={s.label} className="stat-card" style={{ '--stat-color': s.color, '--stat-color-subtle': s.colorSubtle } as React.CSSProperties}>
            <div className="stat-icon">
              <s.icon size={20} />
            </div>
            <div className="stat-content">
              <div className="stat-label">{s.label}</div>
              <div className="stat-value" style={{ fontSize: typeof s.value === 'string' && s.value.length > 10 ? 18 : 28 }}>
                {s.value}
              </div>
              <div className="stat-trend">{s.trend}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Two column layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 'var(--space-6)', alignItems: 'start' }}>

        {/* Expiry Alerts Panel */}
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <FileWarning size={16} style={{ display: 'inline', marginRight: 8, color: 'var(--status-danger)' }} />
                Document Expiry Alerts
              </div>
              <div className="card-subtitle">{allAlerts.length} items requiring attention</div>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/employees')}>
              View All <ArrowRight size={13} />
            </button>
          </div>

          <div style={{ maxHeight: 400, overflowY: 'auto' }}>
            {allAlerts.length === 0 ? (
              <div className="empty-state" style={{ padding: '40px 24px' }}>
                <div className="empty-state-icon"><FileWarning size={32} /></div>
                <div className="empty-state-title">All Documents Up to Date</div>
                <div className="empty-state-desc">No expiring documents in the next 90 days.</div>
              </div>
            ) : (
              <table className="data-table" style={{ borderRadius: 0 }}>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Document</th>
                    <th>Expiry Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {allAlerts.slice(0, 20).map((alert: {
                    employeeId: string; employeeCode: string; fullName: string;
                    department: string; label: string; expiryDate: string;
                    status: keyof typeof EXPIRY_STATUS_CONFIG; daysRemaining: number
                  }, i: number) => {
                    const cfg = EXPIRY_STATUS_CONFIG[alert.status]
                    return (
                      <tr key={i}>
                        <td>
                          <div className="primary" style={{ fontSize: 13 }}>{alert.fullName}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{alert.employeeCode} · {alert.department}</div>
                        </td>
                        <td>{alert.label}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                          {dayjs(alert.expiryDate).format('DD MMM YYYY')}
                        </td>
                        <td>
                          <span className={`badge ${cfg.cls}`}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.dotColor, flexShrink: 0 }} />
                            {alert.daysRemaining < 0 ? `${Math.abs(alert.daysRemaining)}d overdue` : `${alert.daysRemaining}d left`}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Recent Payrolls */}
        <div>
          <div className="card mb-4">
            <div className="card-header">
              <div className="card-title">
                <DollarSign size={15} style={{ display: 'inline', marginRight: 8, color: 'var(--status-success)' }} />
                Payroll History
              </div>
            </div>
            <div className="card-body" style={{ padding: 0 }}>
              {(payrollRuns ?? []).slice(0, 6).map((run: {
                id: string; period_month?: number; periodMonth?: number;
                period_year?: number; periodYear?: number;
                total_net?: number; totalNet?: number;
                status: string; total_employees?: number; totalEmployees?: number
              }) => {
                const month = run.period_month ?? run.periodMonth ?? 0
                const year = run.period_year ?? run.periodYear ?? 0
                const net = run.total_net ?? run.totalNet ?? 0
                const empCount = run.total_employees ?? run.totalEmployees ?? 0
                return (
                  <div key={run.id} style={{
                    display: 'flex', alignItems: 'center', padding: '12px 20px',
                    borderBottom: '1px solid var(--border-subtle)', gap: 12
                  }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: 'var(--radius-md)',
                      background: 'var(--status-success-bg)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <DollarSign size={16} color="var(--status-success)" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        {dayjs(`${year}-${String(month).padStart(2,'0')}-01`).format('MMMM YYYY')}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{empCount} employees</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--status-success)' }}>
                        AED {net.toLocaleString()}
                      </div>
                      <span className={`badge ${run.status === 'FINALIZED' || run.status === 'SIF_EXPORTED' ? 'badge-success' : 'badge-muted'}`} style={{ fontSize: 10 }}>
                        {run.status}
                      </span>
                    </div>
                  </div>
                )
              })}
              {(!payrollRuns || payrollRuns.length === 0) && (
                <div className="empty-state" style={{ padding: 32 }}>
                  <div className="empty-state-title">No payroll runs yet</div>
                </div>
              )}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="card">
            <div className="card-header"><div className="card-title">Quick Actions</div></div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { label: 'Add New Employee', icon: Users, to: '/employees', color: '#3B82F6' },
                { label: 'Import Attendance', icon: Clock, to: '/attendance', color: '#8B5CF6' },
                { label: 'Run Payroll', icon: Activity, to: '/payroll', color: '#10B981' },
                { label: 'Manage Leave', icon: CalendarClock, to: '/leave', color: '#F59E0B' }
              ].map(action => (
                <button key={action.label} className="btn btn-secondary w-full"
                  style={{ justifyContent: 'flex-start', gap: 10 }}
                  onClick={() => navigate(action.to)}>
                  <action.icon size={15} color={action.color} />
                  {action.label}
                  <ArrowRight size={13} style={{ marginLeft: 'auto', color: 'var(--text-muted)' }} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
