import { useQuery } from '@tanstack/react-query'
import { X, Printer } from 'lucide-react'
import dayjs from 'dayjs'

interface PayslipModalProps {
  runId: string
  employeeId: string
  month: number
  year: number
  onClose: () => void
}

function Row({ label, value, bold, color }: { label: string; value: string | number; bold?: boolean; color?: string }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '6px 0', borderBottom: '1px solid var(--border-subtle)'
    }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{label}</span>
      <span style={{ fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: bold ? 700 : 500, color: color ?? 'var(--text-primary)' }}>
        AED {typeof value === 'number' ? value.toLocaleString('en-AE', { minimumFractionDigits: 2 }) : value}
      </span>
    </div>
  )
}

export default function PayslipModal({ runId, employeeId, month, year, onClose }: PayslipModalProps) {
  const { data, isLoading } = useQuery({
    queryKey: ['payslip', runId, employeeId],
    queryFn: async () => (await window.api.payroll.getPayslipData(runId, employeeId))?.data
  })

  function handlePrint() {
    window.print()
  }

  if (isLoading || !data) {
    return (
      <div className="modal-overlay">
        <div className="modal modal-md">
          <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
            <div className="spinner" style={{ width: 32, height: 32 }} />
          </div>
        </div>
      </div>
    )
  }

  const { entry, employee, settings } = data
  if (!entry || !employee) return null

  const monthName = dayjs(`${year}-${String(month).padStart(2, '0')}-01`).format('MMMM YYYY')

  return (
    <div className="modal-overlay">
      <div className="modal modal-md" id="payslip-print">
        <div className="modal-header" style={{ background: 'linear-gradient(135deg, #1E3A5F 0%, #0F2040 100%)' }}>
          <div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 4 }}>
              SALARY SLIP
            </div>
            <div className="modal-title" style={{ color: '#fff', fontSize: 18 }}>
              {settings?.company_name ?? settings?.companyName ?? 'AMC Medical Centre'}
            </div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>{monthName}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={handlePrint} style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', border: 'none' }}>
              <Printer size={13} /> Print
            </button>
            <button className="btn-icon" onClick={onClose} style={{ color: '#fff' }}><X size={18} /></button>
          </div>
        </div>

        <div className="modal-body">
          {/* Employee Info */}
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 1fr',
            gap: 12, padding: '16px 0', marginBottom: 16,
            borderBottom: '2px solid var(--border-subtle)'
          }}>
            {[
              ['Employee Name', employee.fullName],
              ['Employee Code', employee.employeeCode],
              ['Designation', employee.designation],
              ['IBAN', entry.iban || '—'],
              ['Period', monthName],
              ['Working Days', `${entry.workingDays}`]
            ].map(([label, val]) => (
              <div key={label}>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: 2 }}>{label}</div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{val}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            {/* Earnings */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--status-success)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 10 }}>
                EARNINGS
              </div>
              <Row label="Basic Salary" value={entry.basicSalary} />
              <Row label="Housing Allowance" value={entry.housingAllowance} />
              <Row label="Transport Allowance" value={entry.transportAllowance} />
              {entry.otherAllowances > 0 && <Row label="Other Allowances" value={entry.otherAllowances} />}
              {entry.normalOtAmount > 0 && <Row label={`Normal OT (${entry.normalOtHours?.toFixed(1)}h × 1.25x)`} value={entry.normalOtAmount} />}
              {entry.holidayOtAmount > 0 && <Row label={`Holiday OT (${entry.holidayOtHours?.toFixed(1)}h × 1.5x)`} value={entry.holidayOtAmount} />}
              {entry.manualAdditions > 0 && <Row label={entry.manualAdditionsNote || 'Additional Payments'} value={entry.manualAdditions} />}
              <div style={{ paddingTop: 8 }}>
                <Row label="Total Earnings" value={entry.totalEarnings} bold color="var(--status-success)" />
              </div>
            </div>

            {/* Deductions */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--status-danger)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 10 }}>
                DEDUCTIONS
              </div>
              {entry.absentDeduction > 0 && <Row label={`Absent (${entry.absentDays}d)`} value={entry.absentDeduction} color="var(--status-danger)" />}
              {entry.sickLeaveDeduction > 0 && <Row label="Sick Leave Deduction" value={entry.sickLeaveDeduction} color="var(--status-danger)" />}
              {entry.lateDeduction > 0 && <Row label="Late Arrival Deduction" value={entry.lateDeduction} color="var(--status-danger)" />}
              {entry.manualDeductions > 0 && <Row label={entry.manualDeductionsNote || 'Other Deductions'} value={entry.manualDeductions} color="var(--status-danger)" />}
              {entry.totalDeductions === 0 && (
                <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
                  No deductions this month
                </div>
              )}
              <div style={{ paddingTop: 8 }}>
                <Row label="Total Deductions" value={entry.totalDeductions} bold color="var(--status-danger)" />
              </div>
            </div>
          </div>

          {/* Attendance Summary */}
          <div style={{
            marginTop: 20, background: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)', padding: '12px 16px'
          }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 10 }}>
              ATTENDANCE SUMMARY
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              {[
                { label: 'Present', value: entry.presentDays, color: 'var(--status-success)' },
                { label: 'Absent', value: entry.absentDays, color: entry.absentDays > 0 ? 'var(--status-danger)' : 'var(--text-muted)' },
                { label: 'Annual Leave', value: entry.annualLeaveDays, color: 'var(--status-info)' },
                { label: 'Sick Leave', value: (entry.sickLeave100Days ?? 0) + (entry.sickLeave50Days ?? 0) + (entry.sickLeaveUnpaidDays ?? 0), color: 'var(--status-warning)' }
              ].map(item => (
                <div key={item.label} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: item.color, fontFamily: 'var(--font-mono)' }}>{item.value}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{item.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Net Salary */}
          <div style={{
            marginTop: 16, background: 'linear-gradient(135deg, #0d3320 0%, #0a2218 100%)',
            borderRadius: 'var(--radius-lg)', padding: '20px 24px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            border: '1px solid rgba(16,185,129,0.2)'
          }}>
            <div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginBottom: 4 }}>NET SALARY PAYABLE</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', fontFamily: 'var(--font-mono)' }}>
                Hash: {entry.payslipHash?.slice(0, 16)}…
              </div>
            </div>
            <div style={{ fontSize: 32, fontWeight: 900, color: '#10B981', fontFamily: 'var(--font-mono)' }}>
              AED {entry.netSalary?.toLocaleString('en-AE', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
