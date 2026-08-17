import { Bell, Search, Building } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../store/authStore'
import dayjs from 'dayjs'

export default function TopBar() {
  const today = dayjs().format('dddd, D MMMM YYYY')
  const queryClient = useQueryClient()
  const { selectedCompanyId, setSelectedCompanyId } = useAuthStore()

  const { data: companies } = useQuery({
    queryKey: ['companies'],
    queryFn: async () => (await window.api.companies.list())?.data ?? []
  })

  const { data: alertsData } = useQuery({
    queryKey: ['expiry-alerts'],
    queryFn: async () => {
      const res = await window.api.employees.getExpiryAlerts()
      return res?.data ?? []
    },
    refetchInterval: 5 * 60 * 1000
  })

  const criticalCount = (alertsData ?? []).filter(
    (a: { status: string }) => a.status === 'EXPIRED' || a.status === 'CRITICAL'
  ).length

  function handleCompanyChange(id: string) {
    setSelectedCompanyId(id)
    queryClient.invalidateQueries()
  }

  return (
    <header className="app-topbar">
      <div className="search-bar" style={{ flex: 1, maxWidth: 360 }}>
        <Search size={16} className="search-bar-icon" />
        <input
          className="form-input"
          placeholder="Quick search employees…"
          style={{ background: 'var(--bg-elevated)', paddingLeft: 36 }}
        />
      </div>

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 16 }}>
        {/* Global Company / Branch Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-elevated)', padding: '4px 12px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
          <Building size={14} color="var(--brand-primary)" />
          <select
            className="form-select"
            style={{ border: 'none', background: 'transparent', padding: '2px 6px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
            value={selectedCompanyId}
            onChange={e => handleCompanyChange(e.target.value)}
          >
            <option value="ALL">🏢 All Companies / Branches</option>
            {(companies ?? []).map((c: { id: string; code: string; companyName: string }) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.companyName}
              </option>
            ))}
          </select>
        </div>

        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{today}</span>

        <div style={{ position: 'relative' }}>
          <button className="btn-icon" style={{ position: 'relative' }} title="Document Expiry Alerts">
            <Bell size={18} />
            {criticalCount > 0 && (
              <span style={{
                position: 'absolute', top: 2, right: 2,
                width: 8, height: 8, borderRadius: '50%',
                background: 'var(--status-danger)',
                border: '2px solid var(--bg-surface)'
              }} />
            )}
          </button>
        </div>

        <div style={{ width: 1, height: 20, background: 'var(--border-subtle)' }} />

        <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--status-success)' }} />
          Offline — Local Only
        </div>
      </div>
    </header>
  )
}
