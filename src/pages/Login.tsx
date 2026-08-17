import { useState, useEffect } from 'react'
import { Lock, User, Eye, EyeOff, Shield, Key, CheckCircle, Check, Copy, Award, UserPlus, Building } from 'lucide-react'
import { useAuthStore } from '../store/authStore'

export default function LoginPage() {
  const { setToken, setDbPassphrase, setDbInitialized } = useAuthStore()
  const [step, setStep] = useState<'license' | 'create-admin' | 'login'>('license')
  const [licenseKey, setLicenseKey] = useState('')
  const [licensedTo, setLicensedTo] = useState('AMC Medical Centre')
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  // First admin setup state
  const [adminFullName, setAdminFullName] = useState('System Administrator')
  const [adminUsername, setAdminUsername] = useState('admin')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminConfirmPass, setAdminConfirmPass] = useState('')
  const [activeDbPassphrase, setActiveDbPassphrase] = useState('')

  const [initialChecking, setInitialChecking] = useState(true)

  // License info state
  const [licenseInfo, setLicenseInfo] = useState<{
    machineId: string
    isLicensed: boolean
    licenseKey: string | null
    maskedLicenseKey: string
    licensedTo: string
    copyrightNotice: string
    developerCredits: string
  } | null>(null)

  useEffect(() => {
    async function loadLicenseAndAutoUnlock() {
      setInitialChecking(true)
      try {
        const res = await window.api.license.getDetails()
        if (res?.success && res.data) {
          setLicenseInfo(res.data)
          if (res.data.licensedTo) {
            setLicensedTo(res.data.licensedTo)
          }
          if (res.data.isLicensed && res.data.licenseKey) {
            setLicenseKey(res.data.licenseKey)
            // Auto unlock database using stored valid commercial license
            const licRes = await window.api.license.activate(res.data.licenseKey, res.data.licensedTo || 'MKA Medical Centre')
            const derivedKey = (licRes?.success && licRes.data?.dbPassphrase) ? licRes.data.dbPassphrase : res.data.licenseKey
            const initRes = await window.api.setup.initDb(derivedKey)
            if (initRes?.success) {
              setDbPassphrase(derivedKey)
              setActiveDbPassphrase(derivedKey)
              setDbInitialized(true)
              if (initRes.data?.needsFirstAdmin) {
                setStep('create-admin')
              } else {
                setStep('login')
              }
            }
          }
        }
      } catch (e) {
        console.error('License fetch or auto-unlock failed', e)
      } finally {
        setInitialChecking(false)
      }
    }
    loadLicenseAndAutoUnlock()
  }, [])

  async function handleActivateAndUnlock() {
    if (!licenseKey.trim()) { setError('Software License Key is required.'); return }
    if (!licensedTo.trim()) { setError('Client / Clinic Name is required.'); return }
    setLoading(true)
    setError('')
    try {
      // 1. Activate license key with clinic name
      const licRes = await window.api.license.activate(licenseKey, licensedTo)
      if (licRes?.data && !licRes.data.success) {
        throw new Error(licRes.data.error || 'Invalid License Key.')
      }

      let derivedKey = licenseKey
      if (licRes?.success && licRes.data?.dbPassphrase) {
        derivedKey = licRes.data.dbPassphrase
      }

      // 2. Initialize/unlock DB
      const res = await window.api.setup.initDb(derivedKey)
      if (!res?.success) throw new Error(res?.error ?? 'Failed to unlock encrypted database.')

      setDbPassphrase(derivedKey)
      setActiveDbPassphrase(derivedKey)
      setDbInitialized(true)

      // If database has no users yet, go to initial admin creation step
      if (res.data?.needsFirstAdmin) {
        setStep('create-admin')
      } else {
        setStep('login')
      }
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  async function handleCreateFirstAdmin() {
    if (!adminFullName.trim() || !adminUsername.trim() || !adminPassword.trim()) {
      setError('All fields are required.')
      return
    }
    if (adminPassword !== adminConfirmPass) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await window.api.setup.setupFirstAdmin({
        username: adminUsername.trim(),
        fullName: adminFullName.trim(),
        password: adminPassword,
        passphrase: activeDbPassphrase || licenseKey
      })
      if (!res?.success || !res.data) throw new Error(res?.error ?? 'Failed to create initial admin account.')
      
      setToken(res.data.token, res.data.user)
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  async function handleLogin() {
    if (!username || !password) { setError('All fields are required.'); return }
    setLoading(true)
    setError('')
    try {
      const res = await window.api.auth.login(username, password)
      if (!res?.success || !res.data) throw new Error(res?.error ?? 'Invalid credentials.')
      setToken(res.data.token, res.data.user)
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  function handleCopyMachineId() {
    if (licenseInfo?.machineId) {
      navigator.clipboard.writeText(licenseInfo.machineId)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // Master Auth Modal State (Reset Password or Add User)
  const [showMasterModal, setShowMasterModal] = useState(false)
  const [masterMode, setMasterMode] = useState<'reset' | 'create'>('reset')
  const [masterUsername, setMasterUsername] = useState('admin')
  const [masterFullName, setMasterFullName] = useState('')
  const [masterRole, setMasterRole] = useState<'ADMIN' | 'HR_MANAGER' | 'ACCOUNTANT'>('ADMIN')
  const [masterNewPass, setMasterNewPass] = useState('')
  const [masterLicKey, setMasterLicKey] = useState('')
  const [masterMsg, setMasterMsg] = useState('')
  const [masterLoading, setMasterLoading] = useState(false)

  async function handleMasterSubmit() {
    if (!masterUsername.trim() || !masterNewPass.trim()) {
      setMasterMsg('Username and Password are required.')
      return
    }
    if (masterNewPass.trim().length < 4) {
      setMasterMsg('Password must be at least 4 characters.')
      return
    }
    setMasterLoading(true)
    setMasterMsg('')
    try {
      const licKeyToUse = masterLicKey.trim() || licenseKey
      let derivedPass = licKeyToUse
      const licRes = await window.api.license.activate(licKeyToUse, licensedTo)
      if (licRes?.success && licRes.data?.dbPassphrase) {
        derivedPass = licRes.data.dbPassphrase
      }

      if (masterMode === 'reset') {
        const res = await window.api.auth.resetPasswordWithDbPassphrase({
          dbPassphrase: derivedPass,
          username: masterUsername.trim(),
          newPassword: masterNewPass.trim()
        })
        if (res?.success) {
          setMasterMsg('✓ Password reset successfully! You can now sign in.')
          setPassword(masterNewPass.trim())
          setUsername(masterUsername.trim())
          setTimeout(() => { setShowMasterModal(false); setMasterMsg(''); setMasterNewPass('') }, 1500)
        } else {
          setMasterMsg(`✗ Failed to reset: ${res?.error || 'Invalid credentials or key'}`)
        }
      } else {
        // Create new user using active DB connection
        const res = await window.api.auth.createUser({
          username: masterUsername.trim(),
          fullName: masterFullName.trim() || masterUsername.trim(),
          password: masterNewPass.trim(),
          role: masterRole
        })
        if (res?.success) {
          setMasterMsg(`✓ User '${masterUsername}' created successfully! You can now sign in.`)
          setUsername(masterUsername.trim())
          setPassword(masterNewPass.trim())
          setTimeout(() => { setShowMasterModal(false); setMasterMsg(''); setMasterNewPass('') }, 1500)
        } else {
          setMasterMsg(`✗ Failed to create user: ${res?.error || 'Username may already exist'}`)
        }
      }
    } catch (err) {
      setMasterMsg(`✗ Error: ${String(err)}`)
    } finally {
      setMasterLoading(false)
    }
  }

  if (initialChecking) {
    return (
      <div style={{
        height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        background: 'var(--bg-base)', color: 'var(--text-primary)'
      }}>
        <div className="spinner" style={{ width: 40, height: 40, marginBottom: 16 }} />
        <div style={{ fontWeight: 700, fontSize: 16 }}>Verifying Commercial License & Unlocking System…</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>MKA MedHR System · Designed & Developed by Muheed</div>
      </div>
    )
  }

  return (
    <div style={{
      height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-base)',
      backgroundImage: 'radial-gradient(ellipse at 20% 50%, rgba(59,130,246,0.08) 0%, transparent 60%), radial-gradient(ellipse at 80% 20%, rgba(139,92,246,0.08) 0%, transparent 60%)'
    }}>
      <div style={{ width: '100%', maxWidth: 460, padding: '0 24px' }}>
        {/* Header Logo */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{
            width: 68, height: 68, borderRadius: 18,
            background: 'linear-gradient(135deg, var(--brand-primary) 0%, #8B5CF6 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26, fontWeight: 800, color: '#fff', margin: '0 auto 14px',
            boxShadow: '0 0 40px rgba(59,130,246,0.35)'
          }}>MKA</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>MKA MedHR Management System</h1>
          <div style={{ color: 'var(--brand-primary)', fontSize: 12, fontWeight: 700 }}>
            Designed & Developed by Muheed
          </div>
        </div>

        <div style={{
          background: 'var(--bg-surface)', border: '1px solid var(--border-default)',
          borderRadius: 'var(--radius-xl)', padding: 32,
          boxShadow: 'var(--shadow-xl)'
        }}>
          {step === 'license' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 'var(--radius-md)',
                  background: 'var(--brand-primary-subtle)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--brand-primary)'
                }}>
                  <Award size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>Commercial License Key Activation</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Enter client clinic name & license key to unlock</div>
                </div>
              </div>

              {/* Hardware ID Display */}
              <div style={{
                background: 'var(--bg-elevated)', padding: '10px 14px', borderRadius: 10,
                border: '1px solid var(--border-subtle)', marginBottom: 18,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between'
              }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Hardware Machine Fingerprint ID
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--brand-primary)' }}>
                    {licenseInfo?.machineId || 'Generating Fingerprint…'}
                  </div>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={handleCopyMachineId} title="Copy Hardware ID">
                  {copied ? <Check size={14} color="var(--status-success)" /> : <Copy size={14} />}
                </button>
              </div>

              {/* Client / Clinic Name Field */}
              <div className="form-group">
                <label className="form-label required">Client / Clinic Name</label>
                <div style={{ position: 'relative' }}>
                  <Building size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    className="form-input"
                    placeholder="e.g. AMC Medical Centre or Al Noor Polyclinic"
                    value={licensedTo}
                    onChange={e => setLicensedTo(e.target.value)}
                    style={{ paddingLeft: 34 }}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label required">Software License Key</label>
                <input
                  className="form-input font-mono"
                  placeholder="LIC-MUHEED-XXXX-YYYY-ZZZZ"
                  value={licenseKey}
                  onChange={e => setLicenseKey(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleActivateAndUnlock()}
                  autoFocus
                />
              </div>

              {error && <div className="alert alert-danger" style={{ marginBottom: 16 }}><Lock size={14} />{error}</div>}

              <button
                className="btn btn-primary w-full"
                style={{ padding: '12px', fontSize: 14, justifyContent: 'center', fontWeight: 700 }}
                onClick={handleActivateAndUnlock}
                disabled={loading}
              >
                {loading ? <><div className="spinner" style={{ width: 16, height: 16 }} /> Activating…</> : <><Key size={16} /> Activate License & Unlock</>}
              </button>
            </>
          ) : step === 'create-admin' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 'var(--radius-md)',
                  background: 'var(--status-success-bg)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--status-success)'
                }}>
                  <UserPlus size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>Create Primary Admin Account</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Welcome! Set up your primary administrator login</div>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label required">Administrator Full Name</label>
                <input
                  className="form-input"
                  placeholder="e.g. System Administrator"
                  value={adminFullName}
                  onChange={e => setAdminFullName(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label className="form-label required">Username</label>
                <input
                  className="form-input"
                  placeholder="admin"
                  value={adminUsername}
                  onChange={e => setAdminUsername(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label required">Password</label>
                <input
                  className="form-input"
                  type="password"
                  placeholder="Enter a strong password…"
                  value={adminPassword}
                  onChange={e => setAdminPassword(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label required">Confirm Password</label>
                <input
                  className="form-input"
                  type="password"
                  placeholder="Repeat password…"
                  value={adminConfirmPass}
                  onChange={e => setAdminConfirmPass(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCreateFirstAdmin()}
                />
              </div>

              {error && <div className="alert alert-danger" style={{ marginBottom: 16 }}><Lock size={14} />{error}</div>}

              <button
                className="btn btn-primary w-full"
                style={{ padding: '12px', fontSize: 14, justifyContent: 'center', fontWeight: 700 }}
                onClick={handleCreateFirstAdmin}
                disabled={loading}
              >
                {loading ? <><div className="spinner" style={{ width: 16, height: 16 }} /> Creating Account…</> : '🚀 Create Admin Account & Launch'}
              </button>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 'var(--radius-md)',
                  background: 'var(--status-success-bg)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--status-success)'
                }}>
                  <Shield size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>Authorized Sign In</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Licensed to: {licensedTo}</div>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Username</label>
                <div style={{ position: 'relative' }}>
                  <User size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    className="form-input" type="text" placeholder="Username" value={username}
                    onChange={e => setUsername(e.target.value)} style={{ paddingLeft: 34 }} autoFocus
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    className="form-input" type={showPwd ? 'text' : 'password'} placeholder="Password"
                    value={password} onChange={e => setPassword(e.target.value)}
                    style={{ paddingLeft: 34, paddingRight: 40 }} onKeyDown={e => e.key === 'Enter' && handleLogin()}
                  />
                  <button className="btn-icon" style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }}
                    onClick={() => setShowPwd(p => !p)} type="button">
                    {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {error && <div className="alert alert-danger" style={{ marginBottom: 16 }}><Lock size={14} />{error}</div>}

              <button className="btn btn-primary w-full" style={{ padding: '12px', fontSize: 14, justifyContent: 'center' }}
                onClick={handleLogin} disabled={loading}>
                {loading ? <><div className="spinner" style={{ width: 16, height: 16 }} /> Signing in…</> : 'Sign In'}
              </button>

              <div style={{ textAlign: 'center', marginTop: 16, fontSize: 12, display: 'flex', justifyContent: 'center', gap: 16 }}>
                <button type="button" className="btn-ghost" style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                  onClick={() => setStep('license')}>
                  ← Change License Key
                </button>
                <button type="button" className="btn-ghost" style={{ color: 'var(--brand-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                  onClick={() => { setShowMasterModal(true); setMasterLicKey(licenseKey); setMasterUsername(username || 'admin'); }}>
                  🔑 Reset Password / Add User
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer Credits & Copyright */}
        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>
            Designed & Developed by Muheed
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
            © 2026 MKA MedHR System · All Rights Reserved
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
            🔒 Standalone Offline Desktop App · Hardware Encrypted
          </div>
        </div>
      </div>

      {/* Master Authentication Modal (Reset Password or Add User) */}
      {showMasterModal && (
        <div className="modal-overlay">
          <div className="modal modal-md">
            <div className="modal-header">
              <div>
                <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Key size={18} color="var(--brand-primary)" /> Account Management (Master Auth)
                </div>
                <div className="modal-subtitle">Reset user password or register a new system user using License Key</div>
              </div>
              <button className="btn-icon" onClick={() => setShowMasterModal(false)}>✕</button>
            </div>

            <div className="modal-body">
              <div className="tabs" style={{ marginBottom: 16 }}>
                <button
                  className={`tab ${masterMode === 'reset' ? 'active' : ''}`}
                  onClick={() => setMasterMode('reset')}
                  type="button"
                >
                  <Key size={14} /> Reset Password
                </button>
                <button
                  className={`tab ${masterMode === 'create' ? 'active' : ''}`}
                  onClick={() => setMasterMode('create')}
                  type="button"
                >
                  <UserPlus size={14} /> Add New User
                </button>
              </div>

              {masterMode === 'create' && (
                <div className="form-group">
                  <label className="form-label required">Full Name</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Sarah Ahmed"
                    value={masterFullName}
                    onChange={e => setMasterFullName(e.target.value)}
                  />
                </div>
              )}

              <div className="form-group">
                <label className="form-label required">Username</label>
                <input
                  className="form-input"
                  placeholder="e.g. admin or sarah.hr"
                  value={masterUsername}
                  onChange={e => setMasterUsername(e.target.value)}
                />
              </div>

              {masterMode === 'create' && (
                <div className="form-group">
                  <label className="form-label required">System Role</label>
                  <select className="form-select" value={masterRole} onChange={e => setMasterRole(e.target.value as any)}>
                    <option value="ADMIN">Admin (Full Control)</option>
                    <option value="HR_MANAGER">HR Manager</option>
                    <option value="ACCOUNTANT">Accountant</option>
                  </select>
                </div>
              )}

              <div className="form-group">
                <label className="form-label required">Software License Key</label>
                <input
                  className="form-input font-mono"
                  placeholder="LIC-MUHEED-XXXX-YYYY-ZZZZ"
                  value={masterLicKey}
                  onChange={e => setMasterLicKey(e.target.value)}
                />
                <div className="form-hint">Proves ownership of database & system license</div>
              </div>

              <div className="form-group">
                <label className="form-label required">{masterMode === 'reset' ? 'New Password' : 'Password'}</label>
                <input
                  className="form-input"
                  type="password"
                  placeholder="Enter password…"
                  value={masterNewPass}
                  onChange={e => setMasterNewPass(e.target.value)}
                />
              </div>

              {masterMsg && (
                <div className={`alert ${masterMsg.startsWith('✓') ? 'alert-success' : 'alert-danger'}`} style={{ marginBottom: 16 }}>
                  {masterMsg}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowMasterModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleMasterSubmit} disabled={masterLoading}>
                {masterLoading ? 'Processing…' : masterMode === 'reset' ? 'Reset Password' : 'Create System User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
