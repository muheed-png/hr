import { useQuery } from '@tanstack/react-query'
import { FileBarChart2, Download, FileWarning, Users, DollarSign, CalendarDays } from 'lucide-react'
import dayjs from 'dayjs'

export default function ReportsPage() {
  const { data: payrollRuns } = useQuery({
    queryKey: ['payroll-runs'],
    queryFn: async () => (await window.api.payroll.listRuns())?.data ?? []
  })

  const { data: alerts } = useQuery({
    queryKey: ['expiry-alerts'],
    queryFn: async () => (await window.api.employees.getExpiryAlerts())?.data ?? []
  })

  async function handlePayrollExcel(runId: string) {
    await window.api.payroll.exportExcel(runId)
  }

  async function handleWpsExport(runId: string) {
    await window.api.payroll.generateWps(runId)
  }

  const EXPIRY_COLORS: Record<string, { bg: string; color: string }> = {
    EXPIRED: { bg: 'var(--status-danger-bg)', color: 'var(--status-danger)' },
    CRITICAL: { bg: 'var(--status-danger-bg)', color: 'var(--status-danger)' },
    WARNING: { bg: 'var(--status-warning-bg)', color: 'var(--status-warning)' },
    CAUTION: { bg: 'var(--status-orange-bg)', color: 'var(--status-orange)' }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Reports</div>
          <div className="page-subtitle">Generate and export compliance and payroll reports</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }}>
        {/* Payroll Reports */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <DollarSign size={15} style={{ display: 'inline', marginRight: 8, color: 'var(--status-success)' }} />
              Payroll Reports
            </div>
          </div>
          <div style={{ maxHeight: 400, overflowY: 'auto' }}>
            {(payrollRuns ?? []).map((run: {
              id: string; period_month?: number; periodMonth?: number;
              period_year?: number; periodYear?: number; status: string;
              total_employees?: number; totalEmployees?: number; total_net?: number; totalNet?: number
            }) => {
              const m = run.period_month ?? run.periodMonth ?? 0
              const y = run.period_year ?? run.periodYear ?? 0
              const net = run.total_net ?? run.totalNet ?? 0
              const emps = run.total_employees ?? run.totalEmployees ?? 0
              const isFinalized = run.status === 'FINALIZED' || run.status === 'SIF_EXPORTED'

              return (
                <div key={run.id} style={{
                  padding: '14px 20px', borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex', alignItems: 'center', gap: 12
                }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {dayjs(`${y}-${String(m).padStart(2, '0')}-01`).format('MMMM YYYY')}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {emps} employees · AED {net.toLocaleString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {isFinalized && (
                      <>
                        <button className="btn btn-secondary btn-sm" onClick={() => handlePayrollExcel(run.id)}>
                          <Download size={12} /> Excel
                        </button>
                        <button className="btn btn-primary btn-sm" onClick={() => handleWpsExport(run.id)}>
                          <Download size={12} /> WPS SIF
                        </button>
                      </>
                    )}
                    {!isFinalized && (
                      <span className="badge badge-warning">Draft</span>
                    )}
                  </div>
                </div>
              )
            })}
            {(!payrollRuns || payrollRuns.length === 0) && (
              <div className="empty-state" style={{ padding: 40 }}>
                <div className="empty-state-title">No payroll runs yet</div>
              </div>
            )}
          </div>
        </div>

        {/* Document Expiry Report */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <FileWarning size={15} style={{ display: 'inline', marginRight: 8, color: 'var(--status-danger)' }} />
              Document Expiry Report
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => {
              const rows = (alerts ?? []).map((a: {
                employeeCode: string; fullName: string; department: string;
                label: string; expiryDate: string; status: string; daysRemaining: number
              }) =>
                `${a.employeeCode},${a.fullName},${a.department},${a.label},${a.expiryDate},${a.status},${a.daysRemaining}`
              )
              const csv = ['Code,Name,Department,Document,Expiry,Status,Days Remaining', ...rows].join('\n')
              const blob = new Blob([csv], { type: 'text/csv' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url; a.download = `Document_Expiry_${dayjs().format('YYYY-MM-DD')}.csv`; a.click()
              URL.revokeObjectURL(url)
            }}>
              <Download size={12} /> Export CSV
            </button>
          </div>
          <div style={{ maxHeight: 400, overflowY: 'auto' }}>
            <table className="data-table" style={{ borderRadius: 0 }}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Document</th>
                  <th>Expiry</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(alerts ?? []).slice(0, 30).map((alert: {
                  employeeId: string; employeeCode: string; fullName: string;
                  department: string; label: string; expiryDate: string;
                  status: string; daysRemaining: number
                }, i: number) => {
                  const cfg = EXPIRY_COLORS[alert.status]
                  return (
                    <tr key={i}>
                      <td>
                        <div className="primary" style={{ fontSize: 12 }}>{alert.fullName}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{alert.department}</div>
                      </td>
                      <td style={{ fontSize: 12 }}>{alert.label}</td>
                      <td style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}>
                        {dayjs(alert.expiryDate).format('DD MMM YYYY')}
                      </td>
                      <td>
                        <span style={{
                          background: cfg?.bg, color: cfg?.color,
                          fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 99
                        }}>
                          {alert.daysRemaining < 0 ? `${Math.abs(alert.daysRemaining)}d overdue` : `${alert.daysRemaining}d`}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Quick Report Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
        {[
          {
            title: 'Headcount Report',
            desc: 'Active employees by department and nationality',
            icon: Users,
            color: '#3B82F6',
            onClick: async () => {
              const res = await window.api.employees.list({ status: 'ACTIVE', limit: 10000 })
              const rows = (res?.data?.employees ?? []).map((e: {
                employeeCode: string; fullName: string; nationality: string;
                designation: string; contractType: string; dateOfJoining: string;
                department?: { name: string }; employmentStatus: string
              }) =>
                `${e.employeeCode},${e.fullName},${e.nationality},${e.designation},${e.contractType},${e.dateOfJoining},${e.department?.name ?? ''},${e.employmentStatus}`
              )
              const csv = ['Code,Name,Nationality,Designation,Contract,Joining Date,Department,Status', ...rows].join('\n')
              const blob = new Blob([csv], { type: 'text/csv' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url; a.download = `Headcount_${dayjs().format('YYYY-MM-DD')}.csv`; a.click()
              URL.revokeObjectURL(url)
            }
          },
          {
            title: 'Leave Balance Report',
            desc: 'Annual leave accrual and balance for all employees',
            icon: CalendarDays,
            color: '#F59E0B',
            onClick: async () => {
              const res = await window.api.leave.getAllBalances(dayjs().year())
              const rows = (res?.data ?? []).map((b: {
                employeeId: string; year: number; opening_balance?: number; openingBalance?: number;
                accrued: number; taken: number; encashed: number; closing_balance?: number; closingBalance?: number
              }) =>
                `${b.employeeId},${b.year},${b.opening_balance ?? b.openingBalance ?? 0},${b.accrued},${b.taken},${b.encashed},${b.closing_balance ?? b.closingBalance ?? 0}`
              )
              const csv = ['Employee ID,Year,Opening,Accrued,Taken,Encashed,Closing', ...rows].join('\n')
              const blob = new Blob([csv], { type: 'text/csv' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url; a.download = `Leave_Balances_${dayjs().year()}.csv`; a.click()
              URL.revokeObjectURL(url)
            }
          },
          {
            title: 'Salary Summary Report',
            desc: 'Salary structure for all active employees',
            icon: DollarSign,
            color: '#10B981',
            onClick: async () => {
              const res = await window.api.employees.list({ status: 'ACTIVE', limit: 10000 })
              const rows = (res?.data?.employees ?? [])
                .filter((e: { salary?: object }) => e.salary)
                .map((e: {
                  employeeCode: string; fullName: string; designation: string;
                  salary?: { basicSalary: number; housingAllowance: number; transportAllowance: number; grossSalary: number };
                  department?: { name: string }
                }) =>
                  `${e.employeeCode},${e.fullName},${e.designation},${e.department?.name ?? ''},${e.salary?.basicSalary},${e.salary?.housingAllowance},${e.salary?.transportAllowance},${e.salary?.grossSalary}`
                )
              const csv = ['Code,Name,Designation,Department,Basic,Housing,Transport,Gross', ...rows].join('\n')
              const blob = new Blob([csv], { type: 'text/csv' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url; a.download = `Salary_Summary_${dayjs().format('YYYY-MM-DD')}.csv`; a.click()
              URL.revokeObjectURL(url)
            }
          }
        ].map(card => (
          <div key={card.title} className="card" style={{ cursor: 'pointer' }}
            onClick={card.onClick}>
            <div className="card-body" style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
              <div style={{
                width: 44, height: 44, borderRadius: 'var(--radius-md)', flexShrink: 0,
                background: `${card.color}22`,
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <card.icon size={20} color={card.color} />
              </div>
              <div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{card.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>{card.desc}</div>
                <button className="btn btn-secondary btn-sm">
                  <Download size={12} /> Download CSV
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
