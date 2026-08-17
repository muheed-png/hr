import { useState } from 'react'
import { Lock, User, Shield, CheckCircle } from 'lucide-react'
import { useAuthStore } from '../store/authStore'

interface SetupPageProps {
  onComplete: () => void
}

export default function SetupPage({ onComplete }: SetupPageProps) {
  const { setToken, setDbPassphrase, setDbInitialized } = useAuthStore()
  const [step, setStep] = useState(1)
  const [passphrase, setPassphrase] = useState('')
  const [passphraseConfirm, setPassphraseConfirm] = useState('')
  const [username, setUsername] = useState('admin')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSetup() {
    if (passphrase !== passphraseConfirm) { setError('Passphrases do not match.'); return }
    if (passphrase.length < 12) { setError('Passphrase must be at least 12 characters.'); return }
    if (password !== passwordConfirm) { setError('Passwords do not match.'); return }
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return }
    if (!fullName.trim()) { setError('Full name is required.'); return }

    setLoading(true)
    setError('')

    try {
      const res = await window.api.setup.setupFirstAdmin({
        username,
        fullName,
        password,
        passphrase
      })

      if (!res?.success) throw new Error(res?.error ?? 'Setup failed.')

      setDbPassphrase(passphrase)
      setDbInitialized(true)
      setToken(res.data.token, res.data.user)
      setStep(3)
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-base)'
    }}>
      <div style={{ width: '100%', maxWidth: 500, padding: '0 24px' }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 16,
            background: 'linear-gradient(135deg, var(--brand-primary) 0%, #8B5CF6 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 24, fontWeight: 800, color: '#fff', margin: '0 auto 16px',
            boxShadow: '0 0 40px rgba(59,130,246,0.3)'
          }}>AMC</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>First-Time Setup</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Configure your secure local database</p>
        </div>

        {step === 3 ? (
          <div style={{
            background: 'var(--bg-surface)', border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-xl)', padding: 40, textAlign: 'center'
          }}>
            <CheckCircle size={56} color="var(--status-success)" style={{ marginBottom: 16 }} />
            <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Setup Complete!</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: 24, fontSize: 13 }}>
              Your encrypted database has been created and administrator account is ready.
            </p>
            <button className="btn btn-primary" onClick={onComplete}>
              Go to Dashboard
            </button>
          </div>
        ) : (
          <div style={{
            background: 'var(--bg-surface)', border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-xl)', padding: 32
          }}>
            {/* Steps indicator */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 28 }}>
              {[1, 2].map(s => (
                <div key={s} style={{
                  flex: 1, height: 4, borderRadius: 2,
                  background: step >= s ? 'var(--brand-primary)' : 'var(--bg-elevated)',
                  transition: 'all 0.3s ease'
                }} />
              ))}
            </div>

            {step === 1 && (
              <>
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Lock size={16} color="var(--brand-primary)" /> Step 1: Set Database Passphrase
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    This passphrase encrypts your entire database with AES-256. Keep it safe — it cannot be recovered.
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label required">Database Passphrase</label>
                  <input className="form-input" type="password" placeholder="Minimum 12 characters…"
                    value={passphrase} onChange={e => setPassphrase(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label required">Confirm Passphrase</label>
                  <input className="form-input" type="password" placeholder="Repeat passphrase…"
                    value={passphraseConfirm} onChange={e => setPassphraseConfirm(e.target.value)} />
                </div>

                {error && <div className="alert alert-danger">{error}</div>}

                <button className="btn btn-primary w-full" style={{ justifyContent: 'center', padding: '10px' }}
                  onClick={() => {
                    if (passphrase !== passphraseConfirm) { setError('Passphrases do not match.'); return }
                    if (passphrase.length < 12) { setError('Minimum 12 characters required.'); return }
                    setError('')
                    setStep(2)
                  }}>
                  Next: Create Admin Account →
                </button>
              </>
            )}

            {step === 2 && (
              <>
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Shield size={16} color="var(--brand-primary)" /> Step 2: Create Admin Account
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    This is the primary administrator account with full system access.
                  </div>
                </div>

                <div className="form-grid form-grid-2">
                  <div className="form-group">
                    <label className="form-label required">Username</label>
                    <input className="form-input" type="text" value={username} onChange={e => setUsername(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label required">Full Name</label>
                    <input className="form-input" type="text" placeholder="Your full name"
                      value={fullName} onChange={e => setFullName(e.target.value)} />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label required">Password</label>
                  <input className="form-input" type="password" placeholder="Minimum 8 characters…"
                    value={password} onChange={e => setPassword(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label required">Confirm Password</label>
                  <input className="form-input" type="password" placeholder="Repeat password…"
                    value={passwordConfirm} onChange={e => setPasswordConfirm(e.target.value)} />
                </div>

                {error && <div className="alert alert-danger">{error}</div>}

                <div style={{ display: 'flex', gap: 12 }}>
                  <button className="btn btn-secondary" onClick={() => setStep(1)}>← Back</button>
                  <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}
                    onClick={handleSetup} disabled={loading}>
                    {loading ? <><div className="spinner" style={{ width: 16, height: 16 }} /> Setting up…</> : 'Complete Setup'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
