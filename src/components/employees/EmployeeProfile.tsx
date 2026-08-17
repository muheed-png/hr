import { useQuery } from '@tanstack/react-query'
import { X, Edit2, Briefcase, Shield, CreditCard, FileText, Upload } from 'lucide-react'
import dayjs from 'dayjs'

interface EmployeeProfileProps {
  employeeId: string
  onClose: () => void
  onEdit: () => void
}

const EXPIRY_COLORS: Record<string, string> = {
  EXPIRED: 'var(--status-danger)',
  CRITICAL: 'var(--status-danger)',
  WARNING: 'var(--status-warning)',
  CAUTION: 'var(--status-orange)',
  OK: 'var(--status-success)',
  NA: 'var(--text-muted)'
}

function expiryStatus(date?: string | null) {
  if (!date) return 'NA'
  const days = dayjs(date).diff(dayjs(), 'day')
  if (days < 0) return 'EXPIRED'
  if (days <= 30) return 'CRITICAL'
  if (days <= 60) return 'WARNING'
  if (days <= 90) return 'CAUTION'
  return 'OK'
}

function DocRow({ label, number, expiry }: { label: string; number?: string | null; expiry?: string | null }) {
  const status = expiryStatus(expiry)
  const color = EXPIRY_COLORS[status]
  const days = expiry ? dayjs(expiry).diff(dayjs(), 'day') : null

  return (
    <tr>
      <td style={{ color: 'var(--text-muted)', fontSize: 12, padding: '10px 0', borderBottom: '1px solid var(--border-subtle)', paddingRight: 16 }}>{label}</td>
      <td style={{ fontSize: 12, fontFamily: 'var(--font-mono)', padding: '10px 0', borderBottom: '1px solid var(--border-subtle)' }}>
        {number ?? <span style={{ color: 'var(--text-muted)' }}>—</span>}
      </td>
      <td style={{ padding: '10px 0', borderBottom: '1px solid var(--border-subtle)', textAlign: 'right' }}>
        {expiry ? (
          <div>
            <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color }}>{dayjs(expiry).format('DD MMM YYYY')}</div>
            <div style={{ fontSize: 10, color }}>
              {days !== null && (days < 0 ? `${Math.abs(days)}d overdue` : `${days}d remaining`)}
            </div>
          </div>
        ) : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>}
      </td>
    </tr>
  )
}

function InfoRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div style={{ display: 'flex', gap: 12, marginBottom: 10 }}>
      <span style={{ fontSize: 12, color: 'var(--text-muted)', width: 140, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 13, color: value ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: value ? 500 : 400 }}>
        {value ?? '—'}
      </span>
    </div>
  )
}

export default function EmployeeProfile({ employeeId, onClose, onEdit }: EmployeeProfileProps) {
  const { data: emp, isLoading } = useQuery({
    queryKey: ['employee', employeeId],
    queryFn: async () => (await window.api.employees.getById(employeeId))?.data
  })

  const { data: gratuityRes } = useQuery({
    queryKey: ['gratuity-history', employeeId],
    queryFn: async () => (await window.api.gratuity.getHistory(employeeId))?.data ?? []
  })

  if (isLoading || !emp) {
    return (
      <div className="modal-overlay">
        <div className="modal modal-lg">
          <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
            <div className="spinner" style={{ width: 32, height: 32 }} />
          </div>
        </div>
      </div>
    )
  }

  const salary = emp.salary
  const yearsOfService = dayjs().diff(dayjs(emp.dateOfJoining), 'day') / 365.25

  return (
    <div className="modal-overlay">
      <div className="modal modal-xl" style={{ maxHeight: '92vh' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 48, height: 48, borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--brand-primary) 0%, #8B5CF6 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, fontWeight: 800, color: '#fff'
            }}>
              {emp.fullName?.charAt(0)}
            </div>
            <div>
              <div className="modal-title">{emp.fullName}</div>
              <div className="modal-subtitle">
                {emp.employeeCode} · {emp.designation} · {emp.department?.name ?? '—'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={onEdit}>
              <Edit2 size={13} /> Edit
            </button>
            <button className="btn-icon" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            {/* Personal & Employment */}
            <div>
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Briefcase size={13} /> Employment Info
                </div>
                <InfoRow label="Contract Type" value={emp.contractType} />
                <InfoRow label="Date of Joining" value={dayjs(emp.dateOfJoining).format('DD MMMM YYYY')} />
                <InfoRow label="Years of Service" value={`${yearsOfService.toFixed(1)} years`} />
                <InfoRow label="Probation End" value={emp.probationEndDate ? dayjs(emp.probationEndDate).format('DD MMM YYYY') : undefined} />
                <InfoRow label="Status" value={emp.employmentStatus} />
                <InfoRow label="Nationality" value={emp.nationality} />
                <InfoRow label="Phone" value={emp.personalPhone} />
                <InfoRow label="Email" value={emp.personalEmail} />
              </div>

              {salary && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CreditCard size={13} /> Salary Structure
                  </div>
                  <div style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)', padding: 16 }}>
                    {[
                      ['Basic Salary', salary.basicSalary],
                      ['Housing Allowance', salary.housingAllowance],
                      ['Transport Allowance', salary.transportAllowance],
                      ['Other Allowances', (salary.foodAllowance ?? 0) + (salary.telephoneAllowance ?? 0) + (salary.otherAllowance ?? 0)]
                    ].map(([label, val]) => (
                      <div key={label as string} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{label as string}</span>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>AED {(val as number).toLocaleString()}</span>
                      </div>
                    ))}
                    <div style={{ borderTop: '1px solid var(--border-default)', paddingTop: 10, marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                      <strong>Gross Salary</strong>
                      <strong style={{ color: 'var(--status-success)', fontFamily: 'var(--font-mono)' }}>
                        AED {salary.grossSalary?.toLocaleString()}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Compliance Documents */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Shield size={13} /> Compliance & Document Tracking
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textAlign: 'left', paddingBottom: 8 }}>Document</th>
                    <th style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textAlign: 'left', paddingBottom: 8 }}>Number</th>
                    <th style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textAlign: 'right', paddingBottom: 8 }}>Expiry</th>
                  </tr>
                </thead>
                <tbody>
                  <DocRow label="Emirates ID" number={emp.emiratesId} expiry={emp.emiratesIdExpiry} />
                  <DocRow label="Passport" number={emp.passportNumber} expiry={emp.passportExpiry} />
                  <DocRow label="Visa" number={emp.visaNumber} expiry={emp.visaExpiry} />
                  <DocRow label="Labour Card" number={emp.labourCardNumber} expiry={emp.labourCardExpiry} />
                  <DocRow label="Work Permit" number={emp.workPermitNumber} expiry={emp.workPermitExpiry} />
                  <DocRow label={`${emp.licenseAuthority ?? 'Healthcare'} License`} number={emp.healthcareLicenseNumber} expiry={emp.licenseExpiry} />
                  <DocRow label="Malpractice Ins." number={emp.malpracticePolicyNumber} expiry={emp.malpracticeExpiry} />
                  <DocRow label="BLS/ACLS" number={emp.blsAclsCertType} expiry={emp.blsAclsExpiry} />
                </tbody>
              </table>

              {emp.bankIban && (
                <div style={{ marginTop: 20 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FileText size={13} /> Bank / WPS Details
                  </div>
                  <InfoRow label="IBAN" value={emp.bankIban} />
                  <InfoRow label="Bank" value={emp.bankName} />
                  <InfoRow label="WPS Person ID" value={emp.wpsPersonId} />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
