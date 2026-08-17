import { Outlet, NavLink } from 'react-router-dom'
import {
  LayoutDashboard, Users, Clock, CreditCard, CalendarDays,
  FileBarChart2, Settings, LogOut, Shield
} from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import TopBar from './TopBar'

const navItems = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/employees', icon: Users, label: 'Employees' },
  { to: '/attendance', icon: Clock, label: 'Attendance' },
  { to: '/payroll', icon: CreditCard, label: 'Payroll' },
  { to: '/leave', icon: CalendarDays, label: 'Leave Management' },
  { to: '/reports', icon: FileBarChart2, label: 'Reports' },
]

const bottomNav = [
  { to: '/settings', icon: Settings, label: 'Settings' }
]

export default function AppShell() {
  const { user, logout } = useAuthStore()

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="app-sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-logo-mark">MKA</div>
          <div className="sidebar-logo-text">
            <span className="sidebar-logo-title">MKA MedHR</span>
            <span className="sidebar-logo-subtitle">Medical Centre HR & Payroll</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-section">
            <div className="sidebar-section-label">Main Menu</div>
            {navItems.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <item.icon size={16} />
                {item.label}
              </NavLink>
            ))}
          </div>

          <div className="sidebar-section">
            <div className="sidebar-section-label">System</div>
            {bottomNav.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <item.icon size={16} />
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="sidebar-footer">
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '8px 12px', borderRadius: 'var(--radius-md)',
            background: 'var(--bg-elevated)', marginBottom: 8
          }}>
            <div style={{
              width: 32, height: 32, borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--brand-primary) 0%, #8B5CF6 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0
            }}>
              {user?.fullName?.charAt(0) ?? 'U'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.fullName}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Shield size={10} />
                {user?.role?.replace('_', ' ')}
              </div>
            </div>
          </div>

          <button className="btn btn-ghost w-full" style={{ justifyContent: 'flex-start', gap: 8 }} onClick={logout}>
            <LogOut size={15} />
            Sign Out
          </button>

          <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)', textAlign: 'center' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--brand-primary)', letterSpacing: '0.2px' }}>
              Designed & Developed by Muheed
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
              © 2026 MKA MedHR System · All Rights Reserved
            </div>
          </div>
        </div>
      </aside>

      {/* Top Bar */}
      <TopBar />

      {/* Content */}
      <main className="app-content">
        <Outlet />
      </main>
    </div>
  )
}
