import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X, ChevronRight, ChevronLeft, Save, User, Briefcase, CreditCard, FileText, Shield } from 'lucide-react'
import { v4 as uuidv4 } from 'uuid'
import dayjs from 'dayjs'

interface EmployeeFormProps {
  employeeId?: string
  onClose: () => void
  onSaved: () => void
}

const FORM_TABS = [
  { id: 'personal', label: 'Personal Info', icon: User },
  { id: 'employment', label: 'Employment', icon: Briefcase },
  { id: 'salary', label: 'Salary', icon: CreditCard },
  { id: 'compliance', label: 'UAE Compliance', icon: Shield },
  { id: 'bank', label: 'Bank / WPS', icon: FileText }
]

const NATIONALITIES = [
  'Emirati', 'Pakistani', 'Indian', 'Filipino', 'Bangladeshi', 'Nepalese',
  'Sri Lankan', 'Egyptian', 'Jordanian', 'Lebanese', 'Syrian', 'Sudanese',
  'Yemeni', 'Moroccan', 'Tunisian', 'British', 'American', 'Canadian',
  'Australian', 'South African', 'Nigerian', 'Ethiopian', 'Other'
]

export default function EmployeeForm({ employeeId, onClose, onSaved }: EmployeeFormProps) {
  const isEdit = !!employeeId
  const [activeTab, setActiveTab] = useState('personal')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await window.api.settings.getDepartments())?.data ?? []
  })

  const { data: existingEmployee } = useQuery({
    queryKey: ['employee', employeeId],
    queryFn: async () => {
      if (!employeeId) return null
      const res = await window.api.employees.getById(employeeId)
      return res?.data
    },
    enabled: !!employeeId
  })

  const [form, setForm] = useState({
    // Personal
    employeeCode: `EMP-${Date.now().toString().slice(-5)}`,
    fullName: '', fullNameAr: '', nationality: '', dateOfBirth: '',
    gender: '', maritalStatus: '', religion: '',
    personalEmail: '', personalPhone: '',
    emergencyContact: '', emergencyPhone: '',

    // Employment
    departmentId: '', designation: '', contractType: 'UNLIMITED',
    dateOfJoining: dayjs().format('YYYY-MM-DD'),
    probationEndDate: '', contractEndDate: '',

    // UAE Compliance
    emiratesId: '', emiratesIdExpiry: '',
    passportNumber: '', passportExpiry: '',
    visaNumber: '', visaType: '', visaExpiry: '', visaSponsor: '',
    labourCardNumber: '', labourCardExpiry: '',
    workPermitNumber: '', workPermitExpiry: '',
    healthcareLicenseNumber: '', licenseAuthority: '', licenseCategory: '',
    licenseExpiry: '', licenseSpecialty: '',
    malpracticeInsurer: '', malpracticePolicyNumber: '', malpracticeExpiry: '',
    blsAclsCertType: '', blsAclsExpiry: '',

    // Bank / WPS
    bankIban: '', bankName: '', bankRoutingCode: '', wpsPersonId: '',

    notes: ''
  })

  const [salary, setSalary] = useState({
    basicSalary: 0, housingAllowance: 0, transportAllowance: 0,
    foodAllowance: 0, telephoneAllowance: 0, otherAllowance: 0, otherAllowanceLabel: ''
  })

  // Load existing data if editing
  useEffect(() => {
    if (existingEmployee) {
      const emp = existingEmployee
      setForm(prev => ({
        ...prev,
        employeeCode: emp.employeeCode ?? '',
        fullName: emp.fullName ?? '',
        fullNameAr: emp.fullNameAr ?? '',
        nationality: emp.nationality ?? '',
        dateOfBirth: emp.dateOfBirth ?? '',
        gender: emp.gender ?? '',
        maritalStatus: emp.maritalStatus ?? '',
        religion: emp.religion ?? '',
        personalEmail: emp.personalEmail ?? '',
        personalPhone: emp.personalPhone ?? '',
        emergencyContact: emp.emergencyContact ?? '',
        emergencyPhone: emp.emergencyPhone ?? '',
        departmentId: emp.departmentId ?? '',
        designation: emp.designation ?? '',
        contractType: emp.contractType ?? 'UNLIMITED',
        dateOfJoining: emp.dateOfJoining ?? '',
        probationEndDate: emp.probationEndDate ?? '',
        contractEndDate: emp.contractEndDate ?? '',
        emiratesId: emp.emiratesId ?? '',
        emiratesIdExpiry: emp.emiratesIdExpiry ?? '',
        passportNumber: emp.passportNumber ?? '',
        passportExpiry: emp.passportExpiry ?? '',
        visaNumber: emp.visaNumber ?? '',
        visaType: emp.visaType ?? '',
        visaExpiry: emp.visaExpiry ?? '',
        visaSponsor: emp.visaSponsor ?? '',
        labourCardNumber: emp.labourCardNumber ?? '',
        labourCardExpiry: emp.labourCardExpiry ?? '',
        workPermitNumber: emp.workPermitNumber ?? '',
        workPermitExpiry: emp.workPermitExpiry ?? '',
        healthcareLicenseNumber: emp.healthcareLicenseNumber ?? '',
        licenseAuthority: emp.licenseAuthority ?? '',
        licenseCategory: emp.licenseCategory ?? '',
        licenseExpiry: emp.licenseExpiry ?? '',
        licenseSpecialty: emp.licenseSpecialty ?? '',
        malpracticeInsurer: emp.malpracticeInsurer ?? '',
        malpracticePolicyNumber: emp.malpracticePolicyNumber ?? '',
        malpracticeExpiry: emp.malpracticeExpiry ?? '',
        blsAclsCertType: emp.blsAclsCertType ?? '',
        blsAclsExpiry: emp.blsAclsExpiry ?? '',
        bankIban: emp.bankIban ?? '',
        bankName: emp.bankName ?? '',
        bankRoutingCode: emp.bankRoutingCode ?? '',
        wpsPersonId: emp.wpsPersonId ?? '',
        notes: emp.notes ?? ''
      }))

      if (existingEmployee.salary) {
        setSalary({
          basicSalary: existingEmployee.salary.basicSalary ?? 0,
          housingAllowance: existingEmployee.salary.housingAllowance ?? 0,
          transportAllowance: existingEmployee.salary.transportAllowance ?? 0,
          foodAllowance: existingEmployee.salary.foodAllowance ?? 0,
          telephoneAllowance: existingEmployee.salary.telephoneAllowance ?? 0,
          otherAllowance: existingEmployee.salary.otherAllowance ?? 0,
          otherAllowanceLabel: existingEmployee.salary.otherAllowanceLabel ?? ''
        })
      }
    }
  }, [existingEmployee])

  const grossSalary = salary.basicSalary + salary.housingAllowance + salary.transportAllowance +
    salary.foodAllowance + salary.telephoneAllowance + salary.otherAllowance

  function set(field: string, value: string | number) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function setSal(field: string, value: number | string) {
    setSalary(prev => ({ ...prev, [field]: value }))
  }

  async function handleSave() {
    if (!form.fullName.trim()) { setError('Full name is required.'); return }
    if (!form.nationality.trim()) { setError('Nationality is required.'); return }
    if (!form.designation.trim()) { setError('Designation is required.'); return }
    if (!form.dateOfJoining) { setError('Date of joining is required.'); return }
    if (!salary.basicSalary || salary.basicSalary <= 0) { setError('Basic salary must be > 0.'); return }

    setSaving(true)
    setError('')

    try {
      if (isEdit) {
        await window.api.employees.update(employeeId!, form)
        // Update salary if changed
        await window.api.employees.updateSalary(employeeId!, {
          ...salary, grossSalary, effectiveFrom: dayjs().format('YYYY-MM-DD')
        })
      } else {
        await window.api.employees.create(form, salary)
      }
      onSaved()
    } catch (err) {
      setError(String(err))
    } finally {
      setSaving(false)
    }
  }

  const tabIndex = FORM_TABS.findIndex(t => t.id === activeTab)

  return (
    <div className="modal-overlay">
      <div className="modal modal-xl" style={{ maxHeight: '92vh' }}>
        {/* Header */}
        <div className="modal-header">
          <div>
            <div className="modal-title">{isEdit ? 'Edit Employee Profile' : 'New Employee'}</div>
            <div className="modal-subtitle">UAE Federal Decree-Law No. 33 of 2021 Compliant</div>
          </div>
          <button className="btn-icon" onClick={onClose}><X size={18} /></button>
        </div>

        {/* Tab bar */}
        <div className="tabs" style={{ padding: '0 24px', flexShrink: 0 }}>
          {FORM_TABS.map(tab => (
            <button key={tab.id}
              className={`tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}>
              <tab.icon size={14} />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="modal-body">
          {error && <div className="alert alert-danger" style={{ marginBottom: 16 }}>{error}</div>}

          {/* ── PERSONAL INFO ───────────────────────────────────── */}
          {activeTab === 'personal' && (
            <div>
              <div className="form-grid form-grid-3" style={{ marginBottom: 16 }}>
                <div className="form-group">
                  <label className="form-label required">Employee Code</label>
                  <input className="form-input font-mono" value={form.employeeCode}
                    onChange={e => set('employeeCode', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label required">Full Name (English)</label>
                  <input className="form-input" value={form.fullName}
                    onChange={e => set('fullName', e.target.value)} placeholder="As per passport" />
                </div>
                <div className="form-group">
                  <label className="form-label">Full Name (Arabic)</label>
                  <input className="form-input" value={form.fullNameAr}
                    onChange={e => set('fullNameAr', e.target.value)} dir="rtl" />
                </div>
              </div>

              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label className="form-label required">Nationality</label>
                  <select className="form-select" value={form.nationality}
                    onChange={e => set('nationality', e.target.value)}>
                    <option value="">Select…</option>
                    {NATIONALITIES.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Date of Birth</label>
                  <input className="form-input" type="date" value={form.dateOfBirth}
                    onChange={e => set('dateOfBirth', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Gender</label>
                  <select className="form-select" value={form.gender}
                    onChange={e => set('gender', e.target.value)}>
                    <option value="">Select…</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Marital Status</label>
                  <select className="form-select" value={form.maritalStatus}
                    onChange={e => set('maritalStatus', e.target.value)}>
                    <option value="">Select…</option>
                    <option value="SINGLE">Single</option>
                    <option value="MARRIED">Married</option>
                    <option value="DIVORCED">Divorced</option>
                    <option value="WIDOWED">Widowed</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Religion</label>
                  <input className="form-input" value={form.religion}
                    onChange={e => set('religion', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Personal Email</label>
                  <input className="form-input" type="email" value={form.personalEmail}
                    onChange={e => set('personalEmail', e.target.value)} />
                </div>

                <div className="form-group">
                  <label className="form-label">Personal Phone</label>
                  <input className="form-input" value={form.personalPhone}
                    onChange={e => set('personalPhone', e.target.value)} placeholder="+971 50 xxx xxxx" />
                </div>
                <div className="form-group">
                  <label className="form-label">Emergency Contact Name</label>
                  <input className="form-input" value={form.emergencyContact}
                    onChange={e => set('emergencyContact', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Emergency Contact Phone</label>
                  <input className="form-input" value={form.emergencyPhone}
                    onChange={e => set('emergencyPhone', e.target.value)} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea className="form-textarea" value={form.notes}
                  onChange={e => set('notes', e.target.value)} rows={3} />
              </div>
            </div>
          )}

          {/* ── EMPLOYMENT ──────────────────────────────────────── */}
          {activeTab === 'employment' && (
            <div className="form-grid form-grid-2">
              <div className="form-group">
                <label className="form-label required">Department</label>
                <select className="form-select" value={form.departmentId}
                  onChange={e => set('departmentId', e.target.value)}>
                  <option value="">Select department…</option>
                  {(departments ?? []).map((d: { id: string; name: string }) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label required">Designation / Job Title</label>
                <input className="form-input" value={form.designation}
                  onChange={e => set('designation', e.target.value)} placeholder="e.g. General Practitioner" />
              </div>

              <div className="form-group">
                <label className="form-label required">Contract Type</label>
                <select className="form-select" value={form.contractType}
                  onChange={e => set('contractType', e.target.value)}>
                  <option value="UNLIMITED">Unlimited (Permanent)</option>
                  <option value="LIMITED">Limited (Fixed-Term)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label required">Date of Joining</label>
                <input className="form-input" type="date" value={form.dateOfJoining}
                  onChange={e => set('dateOfJoining', e.target.value)} />
              </div>

              <div className="form-group">
                <label className="form-label">Probation End Date</label>
                <input className="form-input" type="date" value={form.probationEndDate}
                  onChange={e => set('probationEndDate', e.target.value)} />
                <div className="form-hint">UAE standard: 6 months maximum</div>
              </div>

              {form.contractType === 'LIMITED' && (
                <div className="form-group">
                  <label className="form-label">Contract End Date</label>
                  <input className="form-input" type="date" value={form.contractEndDate}
                    onChange={e => set('contractEndDate', e.target.value)} />
                </div>
              )}
            </div>
          )}

          {/* ── SALARY ──────────────────────────────────────────── */}
          {activeTab === 'salary' && (
            <div>
              <div className="form-grid form-grid-2">
                <div className="form-group">
                  <label className="form-label required">Basic Salary (AED)</label>
                  <input className="form-input font-mono" type="number" min={0} step={0.01}
                    value={salary.basicSalary || ''}
                    onChange={e => setSal('basicSalary', parseFloat(e.target.value) || 0)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Housing Allowance (AED)</label>
                  <input className="form-input font-mono" type="number" min={0} step={0.01}
                    value={salary.housingAllowance || ''}
                    onChange={e => setSal('housingAllowance', parseFloat(e.target.value) || 0)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Transport Allowance (AED)</label>
                  <input className="form-input font-mono" type="number" min={0} step={0.01}
                    value={salary.transportAllowance || ''}
                    onChange={e => setSal('transportAllowance', parseFloat(e.target.value) || 0)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Food Allowance (AED)</label>
                  <input className="form-input font-mono" type="number" min={0} step={0.01}
                    value={salary.foodAllowance || ''}
                    onChange={e => setSal('foodAllowance', parseFloat(e.target.value) || 0)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Telephone Allowance (AED)</label>
                  <input className="form-input font-mono" type="number" min={0} step={0.01}
                    value={salary.telephoneAllowance || ''}
                    onChange={e => setSal('telephoneAllowance', parseFloat(e.target.value) || 0)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Other Allowance (AED)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input className="form-input font-mono" type="number" min={0} step={0.01}
                      value={salary.otherAllowance || ''}
                      onChange={e => setSal('otherAllowance', parseFloat(e.target.value) || 0)} />
                    <input className="form-input" placeholder="Label…" style={{ width: 130, flexShrink: 0 }}
                      value={salary.otherAllowanceLabel}
                      onChange={e => setSal('otherAllowanceLabel', e.target.value)} />
                  </div>
                </div>
              </div>

              {/* Gross Total */}
              <div style={{
                background: 'var(--bg-elevated)', borderRadius: 'var(--radius-lg)',
                padding: '20px 24px', marginTop: 8,
                border: '1px solid var(--border-default)'
              }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 600 }}>
                  Salary Summary
                </div>
                {[
                  ['Basic Salary', salary.basicSalary],
                  ['Housing Allowance', salary.housingAllowance],
                  ['Transport Allowance', salary.transportAllowance],
                  ['Food Allowance', salary.foodAllowance],
                  ['Telephone Allowance', salary.telephoneAllowance],
                  [`Other (${salary.otherAllowanceLabel || 'Other'})`, salary.otherAllowance]
                ].filter(([, v]) => (v as number) > 0).map(([label, val]) => (
                  <div key={label as string} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>{label as string}</span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>AED {(val as number).toLocaleString()}</span>
                  </div>
                ))}
                <div style={{ borderTop: '1px solid var(--border-default)', marginTop: 10, paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700 }}>Total Gross Salary</span>
                  <span style={{ fontWeight: 800, fontSize: 18, color: 'var(--status-success)', fontFamily: 'var(--font-mono)' }}>
                    AED {grossSalary.toLocaleString('en-AE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ── UAE COMPLIANCE ──────────────────────────────────── */}
          {activeTab === 'compliance' && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 16 }}>
                Identity Documents
              </div>
              <div className="form-grid form-grid-3" style={{ marginBottom: 24 }}>
                <div className="form-group">
                  <label className="form-label">Emirates ID Number</label>
                  <input className="form-input font-mono" value={form.emiratesId}
                    onChange={e => set('emiratesId', e.target.value)} placeholder="784-XXXX-XXXXXXX-X" />
                </div>
                <div className="form-group">
                  <label className="form-label">Emirates ID Expiry</label>
                  <input className="form-input" type="date" value={form.emiratesIdExpiry}
                    onChange={e => set('emiratesIdExpiry', e.target.value)} />
                </div>
                <div />

                <div className="form-group">
                  <label className="form-label">Passport Number</label>
                  <input className="form-input font-mono" value={form.passportNumber}
                    onChange={e => set('passportNumber', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Passport Expiry</label>
                  <input className="form-input" type="date" value={form.passportExpiry}
                    onChange={e => set('passportExpiry', e.target.value)} />
                </div>
                <div />

                <div className="form-group">
                  <label className="form-label">Visa Number</label>
                  <input className="form-input font-mono" value={form.visaNumber}
                    onChange={e => set('visaNumber', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Visa Type</label>
                  <input className="form-input" value={form.visaType}
                    onChange={e => set('visaType', e.target.value)} placeholder="Employment Visa" />
                </div>
                <div className="form-group">
                  <label className="form-label">Visa Expiry</label>
                  <input className="form-input" type="date" value={form.visaExpiry}
                    onChange={e => set('visaExpiry', e.target.value)} />
                </div>

                <div className="form-group">
                  <label className="form-label">Labour Card Number</label>
                  <input className="form-input font-mono" value={form.labourCardNumber}
                    onChange={e => set('labourCardNumber', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Labour Card Expiry</label>
                  <input className="form-input" type="date" value={form.labourCardExpiry}
                    onChange={e => set('labourCardExpiry', e.target.value)} />
                </div>
                <div />

                <div className="form-group">
                  <label className="form-label">Work Permit Number</label>
                  <input className="form-input font-mono" value={form.workPermitNumber}
                    onChange={e => set('workPermitNumber', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Work Permit Expiry</label>
                  <input className="form-input" type="date" value={form.workPermitExpiry}
                    onChange={e => set('workPermitExpiry', e.target.value)} />
                </div>
              </div>

              <div className="divider" />

              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 16, marginTop: 16 }}>
                Healthcare Professional License (DOH / MOH / DHA)
              </div>
              <div className="form-grid form-grid-3" style={{ marginBottom: 24 }}>
                <div className="form-group">
                  <label className="form-label">License Number</label>
                  <input className="form-input font-mono" value={form.healthcareLicenseNumber}
                    onChange={e => set('healthcareLicenseNumber', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Licensing Authority</label>
                  <select className="form-select" value={form.licenseAuthority}
                    onChange={e => set('licenseAuthority', e.target.value)}>
                    <option value="">Select…</option>
                    <option value="DOH">DOH (Abu Dhabi)</option>
                    <option value="DHA">DHA (Dubai)</option>
                    <option value="MOH">MOH (Federal)</option>
                    <option value="HAAD">HAAD</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">License Expiry</label>
                  <input className="form-input" type="date" value={form.licenseExpiry}
                    onChange={e => set('licenseExpiry', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">License Category</label>
                  <input className="form-input" value={form.licenseCategory}
                    onChange={e => set('licenseCategory', e.target.value)} placeholder="e.g. Specialist Physician" />
                </div>
                <div className="form-group">
                  <label className="form-label">Specialty</label>
                  <input className="form-input" value={form.licenseSpecialty}
                    onChange={e => set('licenseSpecialty', e.target.value)} placeholder="e.g. Internal Medicine" />
                </div>
              </div>

              <div className="divider" />

              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 16, marginTop: 16 }}>
                Malpractice Insurance & BLS/ACLS
              </div>
              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label className="form-label">Insurer Name</label>
                  <input className="form-input" value={form.malpracticeInsurer}
                    onChange={e => set('malpracticeInsurer', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Policy Number</label>
                  <input className="form-input font-mono" value={form.malpracticePolicyNumber}
                    onChange={e => set('malpracticePolicyNumber', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Malpractice Expiry</label>
                  <input className="form-input" type="date" value={form.malpracticeExpiry}
                    onChange={e => set('malpracticeExpiry', e.target.value)} />
                </div>

                <div className="form-group">
                  <label className="form-label">BLS/ACLS Cert Type</label>
                  <select className="form-select" value={form.blsAclsCertType}
                    onChange={e => set('blsAclsCertType', e.target.value)}>
                    <option value="">N/A</option>
                    <option value="BLS">BLS</option>
                    <option value="ACLS">ACLS</option>
                    <option value="BOTH">BLS + ACLS</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">BLS/ACLS Expiry</label>
                  <input className="form-input" type="date" value={form.blsAclsExpiry}
                    onChange={e => set('blsAclsExpiry', e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {/* ── BANK / WPS ──────────────────────────────────────── */}
          {activeTab === 'bank' && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 16 }}>
                Bank Account (for WPS Salary Transfer)
              </div>
              <div className="form-grid form-grid-2">
                <div className="form-group">
                  <label className="form-label">IBAN</label>
                  <input className="form-input font-mono" value={form.bankIban}
                    onChange={e => set('bankIban', e.target.value)} placeholder="AE XXXXXXXXXXXXXXXXXX" />
                  <div className="form-hint">UAE IBAN: AE + 21 digits</div>
                </div>
                <div className="form-group">
                  <label className="form-label">Bank Name</label>
                  <input className="form-input" value={form.bankName}
                    onChange={e => set('bankName', e.target.value)} placeholder="e.g. Emirates NBD" />
                </div>
                <div className="form-group">
                  <label className="form-label">Bank Routing Code</label>
                  <input className="form-input font-mono" value={form.bankRoutingCode}
                    onChange={e => set('bankRoutingCode', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">WPS MOL Person ID</label>
                  <input className="form-input font-mono" value={form.wpsPersonId}
                    onChange={e => set('wpsPersonId', e.target.value)} />
                  <div className="form-hint">Ministry of Labour employee reference for WPS</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>

          {tabIndex > 0 && (
            <button className="btn btn-secondary"
              onClick={() => setActiveTab(FORM_TABS[tabIndex - 1].id)}>
              <ChevronLeft size={14} /> Previous
            </button>
          )}

          {tabIndex < FORM_TABS.length - 1 ? (
            <button className="btn btn-primary"
              onClick={() => setActiveTab(FORM_TABS[tabIndex + 1].id)}>
              Next <ChevronRight size={14} />
            </button>
          ) : (
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving
                ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Saving…</>
                : <><Save size={14} /> {isEdit ? 'Update Employee' : 'Create Employee'}</>
              }
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
