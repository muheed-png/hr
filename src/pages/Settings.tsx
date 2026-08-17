import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, Plus, Trash2, Shield, Download, Upload, Building, Calendar, Award } from 'lucide-react'
import dayjs from 'dayjs'

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState('company')

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Settings</div>
          <div className="page-subtitle">System configuration, backup, and user management</div>
        </div>
      </div>

      <div className="tabs" style={{ marginBottom: 24 }}>
        {[
          { id: 'company', label: 'Company & Branches', icon: Building },
          { id: 'license', label: 'License & Copyright', icon: Award },
          { id: 'holidays', label: 'Holidays', icon: Calendar },
          { id: 'users', label: 'Users & Access', icon: Shield },
          { id: 'backup', label: 'Backup & Restore', icon: Shield }
        ].map(tab => (
          <button key={tab.id} className={`tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}>
            <tab.icon size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'company' && <CompanySettings />}
      {activeTab === 'license' && <LicenseSettings />}
      {activeTab === 'holidays' && <HolidayCalendar />}
      {activeTab === 'users' && <UserManagement />}
      {activeTab === 'backup' && <BackupRestore />}
    </div>
  )
}

function CompanySettings() {
  const queryClient = useQueryClient()
  const { data: companies } = useQuery({
    queryKey: ['companies'],
    queryFn: async () => (await window.api.companies.list())?.data ?? []
  })

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await window.api.settings.get())?.data
  })

  const [showModal, setShowModal] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState({
    code: '', companyName: '', companyNameAr: '', licenseNumber: '', trn: '',
    address: '', emirate: 'Abu Dhabi', phone: '', email: '', wpsEmployerId: '', wpsAgentId: ''
  })
  const [saving, setSaving] = useState(false)

  function handleOpenCreate() {
    setEditId(null)
    setForm({
      code: '', companyName: '', companyNameAr: '', licenseNumber: '', trn: '',
      address: '', emirate: 'Abu Dhabi', phone: '', email: '', wpsEmployerId: '', wpsAgentId: ''
    })
    setShowModal(true)
  }

  function handleOpenEdit(c: typeof form & { id: string }) {
    setEditId(c.id)
    setForm({
      code: c.code || '',
      companyName: c.companyName || '',
      companyNameAr: c.companyNameAr || '',
      licenseNumber: c.licenseNumber || '',
      trn: c.trn || '',
      address: c.address || '',
      emirate: c.emirate || 'Abu Dhabi',
      phone: c.phone || '',
      email: c.email || '',
      wpsEmployerId: c.wpsEmployerId || '',
      wpsAgentId: c.wpsAgentId || ''
    })
    setShowModal(true)
  }

  async function handleSaveCompany() {
    if (!form.code || !form.companyName) {
      alert('Code and Company Name are required.')
      return
    }
    setSaving(true)
    try {
      if (editId) {
        await window.api.companies.update(editId, form)
      } else {
        await window.api.companies.create(form)
      }
      queryClient.invalidateQueries({ queryKey: ['companies'] })
      setShowModal(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header">
          <div>
            <div className="card-title"><Building size={16} style={{ display: 'inline', marginRight: 8 }} /> Registered Companies & Branches (Multi-TRN)</div>
            <div className="card-subtitle">Manage multi-company entities, branches, Tax Registration Numbers (TRN), and WPS Employer IDs</div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={handleOpenCreate}>
            <Plus size={14} /> Add Company / Branch
          </button>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Company Name</th>
              <th>TRN (Tax Reg. No)</th>
              <th>Trade License</th>
              <th>WPS Employer ID</th>
              <th>Emirate</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(companies ?? []).length === 0 ? (
              <tr><td colSpan={7}><div className="empty-state" style={{ padding: 32 }}><div className="empty-state-title">No companies registered</div></div></td></tr>
            ) : (
              (companies ?? []).map((c: {
                id: string; code: string; companyName: string; companyNameAr?: string;
                trn?: string; licenseNumber?: string; wpsEmployerId?: string; wpsAgentId?: string;
                emirate: string; address?: string; phone?: string; email?: string
              }) => (
                <tr key={c.id}>
                  <td><span className="badge badge-info">{c.code}</span></td>
                  <td>
                    <div className="primary" style={{ fontWeight: 600 }}>{c.companyName}</div>
                    {c.companyNameAr && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.companyNameAr}</div>}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{c.trn || '—'}</td>
                  <td style={{ fontSize: 12 }}>{c.licenseNumber || '—'}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{c.wpsEmployerId || '—'}</td>
                  <td style={{ fontSize: 12 }}>{c.emirate}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleOpenEdit(c as any)}>
                      Edit Entity
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal for Creating/Editing Entity */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal modal-md">
            <div className="modal-header">
              <div className="modal-title">{editId ? 'Edit Company / Branch' : 'Add New Company / Branch'}</div>
              <button className="btn-icon" onClick={() => setShowModal(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid form-grid-2">
                <div className="form-group">
                  <label className="form-label required">Branch / Company Code</label>
                  <input className="form-input" placeholder="e.g. AMC-AUH" value={form.code}
                    onChange={e => setForm(f => ({ ...f, code: e.target.value }))} disabled={!!editId} />
                </div>
                <div className="form-group">
                  <label className="form-label required">Company Name (English)</label>
                  <input className="form-input" placeholder="e.g. AMC Polyclinic LLC" value={form.companyName}
                    onChange={e => setForm(f => ({ ...f, companyName: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Company Name (Arabic)</label>
                  <input className="form-input" dir="rtl" value={form.companyNameAr}
                    onChange={e => setForm(f => ({ ...f, companyNameAr: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">TRN (Tax Registration Number)</label>
                  <input className="form-input font-mono" placeholder="e.g. 100012345600003" value={form.trn}
                    onChange={e => setForm(f => ({ ...f, trn: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Trade License Number</label>
                  <input className="form-input" value={form.licenseNumber}
                    onChange={e => setForm(f => ({ ...f, licenseNumber: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Emirate</label>
                  <select className="form-select" value={form.emirate}
                    onChange={e => setForm(f => ({ ...f, emirate: e.target.value }))}>
                    <option value="Abu Dhabi">Abu Dhabi</option>
                    <option value="Dubai">Dubai</option>
                    <option value="Sharjah">Sharjah</option>
                    <option value="Ajman">Ajman</option>
                    <option value="Ras Al Khaimah">Ras Al Khaimah</option>
                    <option value="Fujairah">Fujairah</option>
                    <option value="Umm Al Quwain">Umm Al Quwain</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">WPS Employer ID</label>
                  <input className="form-input font-mono" placeholder="e.g. MOL123456789" value={form.wpsEmployerId}
                    onChange={e => setForm(f => ({ ...f, wpsEmployerId: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">WPS Agent ID (Bank Routing)</label>
                  <input className="form-input font-mono" placeholder="e.g. EBILAEADXXX" value={form.wpsAgentId}
                    onChange={e => setForm(f => ({ ...f, wpsAgentId: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input className="form-input" value={form.phone}
                    onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input className="form-input" type="email" value={form.email}
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="form-label">Address</label>
                  <textarea className="form-textarea" rows={2} value={form.address}
                    onChange={e => setForm(f => ({ ...f, address: e.target.value }))} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSaveCompany} disabled={saving}>
                {saving ? 'Saving…' : 'Save Entity'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function HolidayCalendar() {
  const queryClient = useQueryClient()
  const [year, setYear] = useState(dayjs().year())
  const [showForm, setShowForm] = useState(false)
  const [date, setDate] = useState('')
  const [name, setName] = useState('')
  const [nameAr, setNameAr] = useState('')

  const { data: holidays } = useQuery({
    queryKey: ['holidays', year],
    queryFn: async () => (await window.api.settings.getHolidays(year))?.data ?? []
  })

  async function handleAdd() {
    if (!date || !name) return
    await window.api.settings.addHoliday({ date, name, nameAr })
    queryClient.invalidateQueries({ queryKey: ['holidays'] })
    setDate(''); setName(''); setNameAr(''); setShowForm(false)
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this holiday?')) return
    await window.api.settings.deleteHoliday(id)
    queryClient.invalidateQueries({ queryKey: ['holidays'] })
  }

  const UAE_DEFAULT_HOLIDAYS = [
    { date: `${year}-01-01`, name: "New Year's Day" },
    { date: `${year}-12-02`, name: 'UAE National Day' },
    { date: `${year}-12-03`, name: 'UAE National Day (2nd Day)' }
  ]

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-title">Public Holiday Calendar</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select className="form-select" style={{ width: 100 }} value={year} onChange={e => setYear(parseInt(e.target.value))}>
            {[year - 1, year, year + 1].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button className="btn btn-primary btn-sm" onClick={() => setShowForm(!showForm)}>
            <Plus size={14} /> Add Holiday
          </button>
        </div>
      </div>

      {showForm && (
        <div style={{ padding: '16px 20px', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="form-grid form-grid-3" style={{ gap: 12 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label required">Date</label>
              <input className="form-input" type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label required">Holiday Name</label>
              <input className="form-input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Eid Al Fitr" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Arabic Name</label>
              <input className="form-input" value={nameAr} onChange={e => setNameAr(e.target.value)} dir="rtl" />
            </div>
          </div>
          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={handleAdd}>Add Holiday</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </div>
      )}

      <table className="data-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Day</th>
            <th>Holiday Name</th>
            <th>Arabic</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {(holidays ?? []).length === 0 ? (
            <tr><td colSpan={5}>
              <div className="empty-state" style={{ padding: 40 }}>
                <div className="empty-state-title">No holidays configured</div>
                <div className="empty-state-desc">Add UAE public holidays for accurate payroll and attendance calculations.</div>
              </div>
            </td></tr>
          ) : (
            (holidays ?? [])
              .sort((a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date))
              .map((h: { id: string; date: string; name: string; name_ar?: string; nameAr?: string }) => (
                <tr key={h.id}>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                    {dayjs(h.date).format('DD MMM YYYY')}
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {dayjs(h.date).format('dddd')}
                  </td>
                  <td className="primary">{h.name}</td>
                  <td style={{ direction: 'rtl', fontSize: 13 }}>{h.name_ar ?? h.nameAr ?? '—'}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn-icon" style={{ color: 'var(--status-danger)' }}
                      onClick={() => handleDelete(h.id)}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
          )}
        </tbody>
      </table>
    </div>
  )
}

function UserManagement() {
  const queryClient = useQueryClient()
  const { data: users } = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await window.api.auth.listUsers())?.data ?? []
  })

  const [showForm, setShowForm] = useState(false)
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('HR_MANAGER')
  const [saving, setSaving] = useState(false)

  // Reset password state
  const [resetTargetUser, setResetTargetUser] = useState<{ id: string; name: string } | null>(null)
  const [newAdminPassword, setNewAdminPassword] = useState('')

  const ROLE_BADGES: Record<string, string> = {
    ADMIN: 'badge-danger',
    HR_MANAGER: 'badge-info',
    ACCOUNTANT: 'badge-success'
  }

  async function handleCreateUser() {
    setSaving(true)
    try {
      await window.api.auth.createUser({ username, fullName, password, role })
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setShowForm(false)
      setUsername(''); setFullName(''); setPassword('')
    } finally {
      setSaving(false)
    }
  }

  async function handleAdminResetPassword() {
    if (!resetTargetUser || newAdminPassword.length < 8) {
      alert('Password must be at least 8 characters.')
      return
    }
    const res = await window.api.auth.adminResetPassword({ targetUserId: resetTargetUser.id, newPassword: newAdminPassword })
    if (res?.success) {
      alert(`Password for ${resetTargetUser.name} has been reset successfully.`)
      setResetTargetUser(null)
      setNewAdminPassword('')
    } else {
      alert(`Failed to reset password: ${res?.error}`)
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-title"><Shield size={15} style={{ display: 'inline', marginRight: 8 }} /> User Accounts</div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowForm(!showForm)}>
          <Plus size={14} /> Add User
        </button>
      </div>

      {showForm && (
        <div style={{ padding: '16px 20px', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="form-grid form-grid-2" style={{ gap: 12 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label required">Username</label>
              <input className="form-input" value={username} onChange={e => setUsername(e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label required">Full Name</label>
              <input className="form-input" value={fullName} onChange={e => setFullName(e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label required">Password</label>
              <input className="form-input" type="password" value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label required">Role</label>
              <select className="form-select" value={role} onChange={e => setRole(e.target.value)}>
                <option value="ADMIN">Admin</option>
                <option value="HR_MANAGER">HR Manager</option>
                <option value="ACCOUNTANT">Accountant</option>
              </select>
            </div>
          </div>
          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={handleCreateUser} disabled={saving}>
              {saving ? 'Creating…' : 'Create User'}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </div>
      )}

      <table className="data-table">
        <thead>
          <tr><th>Name</th><th>Username</th><th>Role</th><th>Last Login</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
        </thead>
        <tbody>
          {(users ?? []).map((u: {
            id: string; fullName: string; username: string; role: string;
            lastLogin?: string; isActive: boolean
          }) => (
            <tr key={u.id}>
              <td className="primary" style={{ fontWeight: 600 }}>{u.fullName}</td>
              <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{u.username}</td>
              <td><span className={`badge ${ROLE_BADGES[u.role] ?? 'badge-muted'}`}>{u.role.replace('_', ' ')}</span></td>
              <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {u.lastLogin ? dayjs(u.lastLogin).format('DD MMM YYYY HH:mm') : '—'}
              </td>
              <td>
                <span className={`badge ${u.isActive ? 'badge-success' : 'badge-muted'}`}>
                  {u.isActive ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td style={{ textAlign: 'right' }}>
                <button className="btn btn-secondary btn-sm"
                  onClick={() => setResetTargetUser({ id: u.id, name: u.fullName })}>
                  Reset Password
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {resetTargetUser && (
        <div className="modal-overlay">
          <div className="modal modal-sm">
            <div className="modal-header">
              <div className="modal-title">Reset Password for {resetTargetUser.name}</div>
              <button className="btn-icon" onClick={() => setResetTargetUser(null)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label required">New Password</label>
                <input className="form-input" type="password" placeholder="Minimum 8 characters…"
                  value={newAdminPassword} onChange={e => setNewAdminPassword(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setResetTargetUser(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleAdminResetPassword}>Set New Password</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function BackupRestore() {
  const [passphrase, setPassphrase] = useState('')
  const [backingUp, setBackingUp] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [message, setMessage] = useState('')

  async function handleBackup() {
    if (!passphrase) { setMessage('Enter a backup passphrase.'); return }
    const outputPath = await window.api.settings.selectBackupPath()
    if (!outputPath) return

    setBackingUp(true)
    setMessage('')
    try {
      const res = await window.api.backup.create(passphrase, outputPath)
      if (res?.success) {
        setMessage(`✓ Backup created: ${outputPath} (${Math.round(res.data.fileSizeBytes / 1024)} KB)`)
      } else {
        setMessage(`✗ Backup failed: ${res?.error}`)
      }
    } finally {
      setBackingUp(false)
    }
  }

  async function handleRestore() {
    if (!passphrase) { setMessage('Enter the backup passphrase.'); return }
    const backupPath = await window.api.settings.selectRestorePath()
    if (!backupPath) return

    if (!confirm('⚠️ Restore will replace the current database. A copy of current data will be saved automatically. Proceed?')) return

    setRestoring(true)
    setMessage('')
    try {
      const res = await window.api.backup.restore(backupPath, passphrase)
      if (res?.success) {
        setMessage(`✓ Restore successful! Created: ${res.data.manifest.createdAt}. Please restart the application.`)
      } else {
        setMessage(`✗ Restore failed: ${res?.error}`)
      }
    } finally {
      setRestoring(false)
    }
  }

  const [newDbPass, setNewDbPass] = useState('')
  const [confirmDbPass, setConfirmDbPass] = useState('')
  const [dbPassMsg, setDbPassMsg] = useState('')

  async function handleChangeDbPassphrase() {
    if (newDbPass.length < 12) {
      setDbPassMsg('Database passphrase must be at least 12 characters.')
      return
    }
    if (newDbPass !== confirmDbPass) {
      setDbPassMsg('Passphrases do not match.')
      return
    }
    try {
      const res = await window.api.settings.changeDbPassphrase(newDbPass)
      if (res?.success) {
        setDbPassMsg('✓ Database encryption passphrase updated successfully!')
        setNewDbPass('')
        setConfirmDbPass('')
      } else {
        setDbPassMsg(`✗ Failed to update: ${res?.error}`)
      }
    } catch (err) {
      setDbPassMsg(`✗ Error: ${String(err)}`)
    }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Download size={15} style={{ display: 'inline', marginRight: 8 }} />
            Create Encrypted Backup
          </div>
        </div>
        <div className="card-body">
          <div className="alert alert-info" style={{ marginBottom: 20 }}>
            <Shield size={15} />
            <div>Backup is encrypted with AES-256-GCM using your passphrase. Store it separately from the database passphrase.</div>
          </div>

          <div className="form-group">
            <label className="form-label required">Backup Passphrase</label>
            <input className="form-input" type="password" value={passphrase}
              onChange={e => setPassphrase(e.target.value)} placeholder="Enter a strong passphrase…" />
            <div className="form-hint">This passphrase protects your backup file (.enc)</div>
          </div>

          <button className="btn btn-primary w-full" style={{ justifyContent: 'center', padding: '10px' }}
            onClick={handleBackup} disabled={backingUp}>
            {backingUp
              ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Creating backup…</>
              : <><Download size={14} /> Create Encrypted Backup (.enc)</>}
          </button>

          {message && (
            <div className={`alert ${message.startsWith('✓') ? 'alert-success' : 'alert-danger'}`} style={{ marginTop: 12, marginBottom: 0 }}>
              {message}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Upload size={15} style={{ display: 'inline', marginRight: 8 }} />
            Restore from Backup
          </div>
        </div>
        <div className="card-body">
          <div className="alert alert-warning" style={{ marginBottom: 20 }}>
            <Shield size={15} />
            <div>Restoring will replace the current database. A safety copy of your current data will be saved automatically before restoration.</div>
          </div>

          <div className="form-group">
            <label className="form-label required">Backup Passphrase</label>
            <input className="form-input" type="password" value={passphrase}
              onChange={e => setPassphrase(e.target.value)} placeholder="Passphrase used during backup…" />
          </div>

          <button className="btn btn-danger w-full" style={{ justifyContent: 'center', padding: '10px' }}
            onClick={handleRestore} disabled={restoring}>
            {restoring
              ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Restoring…</>
              : <><Upload size={14} /> Select Backup File & Restore</>}
          </button>
        </div>
      </div>

      {/* Change Database Passphrase */}
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <div className="card-header">
          <div className="card-title">
            <Shield size={15} style={{ display: 'inline', marginRight: 8 }} />
            Change Database Encryption Passphrase (AES-256)
          </div>
        </div>
        <div className="card-body">
          <div className="form-grid form-grid-2">
            <div className="form-group">
              <label className="form-label required">New Passphrase</label>
              <input className="form-input" type="password" placeholder="Minimum 12 characters…"
                value={newDbPass} onChange={e => setNewDbPass(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label required">Confirm New Passphrase</label>
              <input className="form-input" type="password" placeholder="Repeat new passphrase…"
                value={confirmDbPass} onChange={e => setConfirmDbPass(e.target.value)} />
            </div>
          </div>
          {dbPassMsg && (
            <div className={`alert ${dbPassMsg.startsWith('✓') ? 'alert-success' : 'alert-danger'}`} style={{ marginBottom: 16 }}>
              {dbPassMsg}
            </div>
          )}
          <button className="btn btn-secondary" onClick={handleChangeDbPassphrase}>
            Re-encrypt Database with New Passphrase
          </button>
        </div>
      </div>
    </div>
  )
}

function LicenseSettings() {
  const [showFullKey, setShowFullKey] = useState(false)
  const { data: licenseInfo } = useQuery({
    queryKey: ['license-info'],
    queryFn: async () => (await window.api.license.getDetails())?.data
  })

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <Award size={16} style={{ display: 'inline', marginRight: 8 }} />
              Commercial License & Ownership Details
            </div>
            <div className="card-subtitle">Official hardware-bound licensing and copyright ownership credentials</div>
          </div>
        </div>
        <div className="card-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }}>
            <div style={{ background: 'var(--bg-elevated)', padding: 20, borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>LICENSED ENTITY</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--brand-primary)' }}>{licenseInfo?.licensedTo || 'MKA Medical Centre'}</div>
              <div style={{ fontSize: 12, color: 'var(--status-success)', marginTop: 4, fontWeight: 600 }}>✓ FULLY LICENSED & ACTIVATED</div>
            </div>
            <div style={{ background: 'var(--bg-elevated)', padding: 20, borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>SYSTEM ARCHITECT & DEVELOPER</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>Designed & Developed by Muheed</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>© 2026 MKA MedHR System · All Rights Reserved</div>
            </div>
          </div>

          <div className="form-grid form-grid-3" style={{ marginBottom: 16 }}>
            <div className="form-group">
              <label className="form-label">Client / Licensed Clinic Name</label>
              <input className="form-input" style={{ fontWeight: 600 }} value={licenseInfo?.licensedTo || 'MKA Medical Centre'} readOnly />
            </div>
            <div className="form-group">
              <label className="form-label">This Machine Hardware ID</label>
              <input className="form-input font-mono" value={licenseInfo?.machineId || ''} readOnly />
            </div>
            <div className="form-group">
              <label className="form-label">Active Commercial License Key</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="form-input font-mono"
                  value={showFullKey ? (licenseInfo?.licenseKey || '') : (licenseInfo?.maskedLicenseKey || 'LIC-MUHEED-••••-••••-****')}
                  readOnly
                  type="text"
                />
                <button
                  type="button"
                  className="btn-icon"
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }}
                  onClick={() => setShowFullKey(s => !s)}
                  title={showFullKey ? 'Hide License Key' : 'Reveal License Key'}
                >
                  {showFullKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
          </div>

          {licenseInfo?.activationDate && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
              Activated on: {dayjs(licenseInfo.activationDate).format('DD MMMM YYYY, HH:mm')}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
