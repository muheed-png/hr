import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Play, CheckCircle, FileDown, Download, Plus, Minus, Eye, DollarSign } from 'lucide-react'
import dayjs from 'dayjs'
import PayslipModal from '../components/payroll/PayslipModal'

type RunStep = 'select' | 'preview' | 'finalized'

export default function PayrollPage() {
  const queryClient = useQueryClient()
  const [step, setStep] = useState<RunStep>('select')
  const [month, setMonth] = useState(dayjs().month() + 1)
  const [year, setYear] = useState(dayjs().year())
  const [runId, setRunId] = useState('')
  const [salaryDate, setSalaryDate] = useState(dayjs().endOf('month').format('YYYY-MM-DD'))
  const [previewData, setPreviewData] = useState<unknown[]>([])
  const [calculating, setCalculating] = useState(false)
  const [finalizing, setFinalizing] = useState(false)
  const [exportingWps, setExportingWps] = useState(false)
  const [viewPayslip, setViewPayslip] = useState<string | null>(null)
  const [adjustments, setAdjustments] = useState<Record<string, { additions: string; deductions: string }>>({})

  const { data: payrollRuns } = useQuery({
    queryKey: ['payroll-runs'],
    queryFn: async () => (await window.api.payroll.listRuns())?.data ?? []
  })

  const months = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: dayjs().month(i).format('MMMM') }))

  async function handleCalculate() {
    setCalculating(true)
    try {
      const runRes = await window.api.payroll.getOrCreate(month, year)
      if (!runRes?.success) throw new Error(runRes?.error)

      const newRunId = runRes.data as string
      setRunId(newRunId)

      // Apply any manual adjustments before calculating
      for (const [empId, adj] of Object.entries(adjustments)) {
        if (parseFloat(adj.additions) > 0) {
          await window.api.payroll.addAdjustment({
            payrollRunId: newRunId, employeeId: empId, type: 'ADDITION',
            category: 'Manual Addition', amount: parseFloat(adj.additions), userId: 'system'
          })
        }
        if (parseFloat(adj.deductions) > 0) {
          await window.api.payroll.addAdjustment({
            payrollRunId: newRunId, employeeId: empId, type: 'DEDUCTION',
            category: 'Manual Deduction', amount: parseFloat(adj.deductions), userId: 'system'
          })
        }
      }

      const calcRes = await window.api.payroll.calculate(newRunId, month, year)
      if (!calcRes?.success) throw new Error(calcRes?.error)

      setPreviewData(calcRes.data as unknown[])
      setStep('preview')
    } catch (err) {
      alert('Calculation failed: ' + String(err))
    } finally {
      setCalculating(false)
    }
  }

  async function handleFinalize() {
    if (!confirm(`Finalize payroll for ${dayjs(`${year}-${String(month).padStart(2, '0')}-01`).format('MMMM YYYY')}? This cannot be undone.`)) return

    setFinalizing(true)
    try {
      const res = await window.api.payroll.finalize(runId, previewData, salaryDate)
      if (!res?.success) throw new Error(res?.error)
      setStep('finalized')
      queryClient.invalidateQueries({ queryKey: ['payroll-runs'] })
    } catch (err) {
      alert('Finalization failed: ' + String(err))
    } finally {
      setFinalizing(false)
    }
  }

  async function handleWpsExport() {
    setExportingWps(true)
    try {
      const res = await window.api.payroll.generateWps(runId)
      if (res?.success) alert(`WPS SIF file exported to:\n${res.data}`)
    } catch (err) {
      alert('WPS export failed: ' + String(err))
    } finally {
      setExportingWps(false)
    }
  }

  async function handleExcelExport() {
    try {
      const res = await window.api.payroll.exportExcel(runId)
      if (res?.success) alert('Excel report exported successfully.')
    } catch (err) {
      alert('Excel export failed: ' + String(err))
    }
  }

  // Totals
  const totals = (previewData as { grossSalary: number; totalEarnings: number; totalDeductions: number; netSalary: number }[]).reduce(
    (acc, e) => ({
      gross: acc.gross + (e.grossSalary ?? 0),
      earnings: acc.earnings + (e.totalEarnings ?? 0),
      deductions: acc.deductions + (e.totalDeductions ?? 0),
      net: acc.net + (e.netSalary ?? 0)
    }),
    { gross: 0, earnings: 0, deductions: 0, net: 0 }
  )

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Payroll Management</div>
          <div className="page-subtitle">Monthly payroll processing with UAE Law compliance</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 24, alignItems: 'start' }}>
        <div>
          {/* Step 1: Select period */}
          {step === 'select' && (
            <div className="card">
              <div className="card-header">
                <div className="card-title">
                  <Play size={15} style={{ display: 'inline', marginRight: 8, color: 'var(--brand-primary)' }} />
                  New Payroll Run
                </div>
              </div>
              <div className="card-body">
                <div className="form-grid form-grid-3" style={{ marginBottom: 20 }}>
                  <div className="form-group">
                    <label className="form-label">Payroll Month</label>
                    <select className="form-select" value={month} onChange={e => setMonth(parseInt(e.target.value))}>
                      {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Year</label>
                    <select className="form-select" value={year} onChange={e => setYear(parseInt(e.target.value))}>
                      {[year - 1, year, year + 1].map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Salary Transfer Date</label>
                    <input className="form-input" type="date" value={salaryDate}
                      onChange={e => setSalaryDate(e.target.value)} />
                  </div>
                </div>

                <div className="alert alert-info" style={{ marginBottom: 20 }}>
                  <DollarSign size={15} />
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>Before running payroll, ensure:</div>
                    <ul style={{ paddingLeft: 16, margin: 0, fontSize: 12 }}>
                      <li>Attendance data for {dayjs(`${year}-${String(month).padStart(2, '0')}-01`).format('MMMM YYYY')} has been imported</li>
                      <li>Leave requests are approved</li>
                      <li>All employee salary structures are up to date</li>
                    </ul>
                  </div>
                </div>

                <button className="btn btn-primary" style={{ padding: '10px 24px' }}
                  onClick={handleCalculate} disabled={calculating}>
                  {calculating
                    ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Calculating…</>
                    : <><Play size={15} /> Calculate Payroll</>}
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Preview */}
          {(step === 'preview' || step === 'finalized') && (
            <div>
              {/* Totals bar */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 16 }}>
                {[
                  { label: 'Employees', value: previewData.length.toString(), color: 'var(--brand-primary)' },
                  { label: 'Total Gross', value: `AED ${totals.gross.toLocaleString()}`, color: 'var(--text-secondary)' },
                  { label: 'Total Deductions', value: `AED ${totals.deductions.toLocaleString()}`, color: 'var(--status-danger)' },
                  { label: 'Total Net Payroll', value: `AED ${totals.net.toLocaleString()}`, color: 'var(--status-success)' }
                ].map(item => (
                  <div key={item.label} style={{
                    background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)', padding: '12px 16px'
                  }}>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 4 }}>{item.label}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: item.color, fontFamily: 'var(--font-mono)' }}>{item.value}</div>
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      Payroll Preview — {dayjs(`${year}-${String(month).padStart(2, '0')}-01`).format('MMMM YYYY')}
                    </div>
                    <div className="card-subtitle">
                      {step === 'finalized' ? '✓ Finalized' : 'Review before finalizing'}
                    </div>
                  </div>
                  {step === 'finalized' && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-secondary btn-sm" onClick={handleExcelExport}>
                        <Download size={13} /> Excel
                      </button>
                      <button className="btn btn-primary btn-sm" onClick={handleWpsExport} disabled={exportingWps}>
                        {exportingWps ? <div className="spinner" style={{ width: 12, height: 12 }} /> : <FileDown size={13} />}
                        Export WPS SIF
                      </button>
                    </div>
                  )}
                </div>

                <div className="data-table-wrapper" style={{ border: 'none', borderRadius: 0, maxHeight: 500, overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Days</th>
                        <th>Present</th>
                        <th>Absent</th>
                        <th>OT Hrs</th>
                        <th>Gross (AED)</th>
                        <th>Deductions</th>
                        <th>Net Salary</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(previewData as {
                        employeeId: string; employeeCode: string; fullName: string; designation: string;
                        workingDays: number; presentDays: number; absentDays: number;
                        normalOtHours: number; holidayOtHours: number;
                        grossSalary: number; totalDeductions: number; netSalary: number
                      }[]).map((entry) => (
                        <tr key={entry.employeeId}>
                          <td>
                            <div className="primary" style={{ fontWeight: 600, fontSize: 13 }}>{entry.fullName}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{entry.employeeCode} · {entry.designation}</div>
                          </td>
                          <td style={{ fontSize: 13, fontFamily: 'var(--font-mono)' }}>{entry.workingDays}</td>
                          <td style={{ fontSize: 13, color: 'var(--status-success)', fontFamily: 'var(--font-mono)' }}>{entry.presentDays}</td>
                          <td style={{ fontSize: 13, color: entry.absentDays > 0 ? 'var(--status-danger)' : 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            {entry.absentDays}
                          </td>
                          <td style={{ fontSize: 13, fontFamily: 'var(--font-mono)' }}>
                            {((entry.normalOtHours ?? 0) + (entry.holidayOtHours ?? 0)).toFixed(1)}
                          </td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                            {entry.grossSalary?.toLocaleString()}
                          </td>
                          <td style={{ color: 'var(--status-danger)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                            {entry.totalDeductions > 0 ? `(${entry.totalDeductions?.toLocaleString()})` : '—'}
                          </td>
                          <td style={{ fontWeight: 700, color: 'var(--status-success)', fontFamily: 'var(--font-mono)', fontSize: 14 }}>
                            {entry.netSalary?.toLocaleString()}
                          </td>
                          <td>
                            <button className="btn-icon" title="View Payslip"
                              onClick={() => setViewPayslip(entry.employeeId)}>
                              <Eye size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {step === 'preview' && (
                  <div style={{
                    padding: '16px 20px', borderTop: '1px solid var(--border-subtle)',
                    display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10
                  }}>
                    <button className="btn btn-ghost" onClick={() => setStep('select')}>← Back</button>
                    <button className="btn btn-success" style={{ padding: '10px 24px' }}
                      onClick={handleFinalize} disabled={finalizing}>
                      {finalizing
                        ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Finalizing…</>
                        : <><CheckCircle size={15} /> Finalize Payroll</>}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Payroll history sidebar */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">Payroll History</div>
          </div>
          <div style={{ maxHeight: 600, overflowY: 'auto' }}>
            {(payrollRuns ?? []).map((run: {
              id: string; period_month?: number; periodMonth?: number;
              period_year?: number; periodYear?: number;
              total_net?: number; totalNet?: number;
              status: string; total_employees?: number; totalEmployees?: number
            }) => {
              const m = run.period_month ?? run.periodMonth ?? 0
              const y = run.period_year ?? run.periodYear ?? 0
              const net = run.total_net ?? run.totalNet ?? 0
              const emps = run.total_employees ?? run.totalEmployees ?? 0
              const isFinalized = run.status === 'FINALIZED' || run.status === 'SIF_EXPORTED'

              return (
                <div key={run.id} style={{
                  padding: '14px 16px', borderBottom: '1px solid var(--border-subtle)',
                  cursor: 'pointer'
                }} onClick={() => {
                  setRunId(run.id)
                  setMonth(m)
                  setYear(y)
                  if (isFinalized) {
                    window.api.payroll.getEntries(run.id).then((res: { data: unknown[] }) => {
                      if (res?.data) { setPreviewData(res.data); setStep('finalized') }
                    })
                  }
                }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    {dayjs(`${y}-${String(m).padStart(2,'0')}-01`).format('MMMM YYYY')}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                    {emps} employees
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 700, color: 'var(--status-success)', fontSize: 13, fontFamily: 'var(--font-mono)' }}>
                      AED {net.toLocaleString()}
                    </span>
                    <span className={`badge ${isFinalized ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: 10 }}>
                      {run.status}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Payslip Modal */}
      {viewPayslip && runId && (
        <PayslipModal
          runId={runId}
          employeeId={viewPayslip}
          month={month}
          year={year}
          onClose={() => setViewPayslip(null)}
        />
      )}
    </div>
  )
}
