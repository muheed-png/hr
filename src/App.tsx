import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from './store/authStore'

// Pages
import LoginPage from './pages/Login'
import SetupPage from './pages/Setup'
import DashboardPage from './pages/Dashboard'
import EmployeesPage from './pages/Employees'
import AttendancePage from './pages/Attendance'
import PayrollPage from './pages/Payroll'
import LeavePage from './pages/Leave'
import ReportsPage from './pages/Reports'
import SettingsPage from './pages/Settings'
import AppShell from './components/layout/AppShell'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false
    }
  }
})

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore(s => s.token)
  if (!token) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  const { token, isDbInitialized, setDbInitialized } = useAuthStore()
  const [firstRun, setFirstRun] = useState<boolean | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    async function checkFirstRun() {
      try {
        if (!window.api?.setup) {
          console.warn('IPC bridge window.api is loading or running in web mode.')
          setChecking(false)
          return
        }
        const result = await window.api.setup.isFirstRun()
        if (result?.success) {
          setFirstRun(result.data.isFirstRun)
        }
      } catch (err) {
        console.error(err)
      } finally {
        setChecking(false)
      }
    }
    checkFirstRun()
  }, [])

  if (checking) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100vh', flexDirection: 'column', gap: '16px',
        background: 'var(--bg-base)', color: 'var(--text-muted)'
      }}>
        <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
        <span style={{ fontSize: 14 }}>Starting AMC HR & Payroll…</span>
      </div>
    )
  }

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Setup / First Run */}
          <Route path="/setup" element={firstRun ? <SetupPage onComplete={() => setFirstRun(false)} /> : <Navigate to="/login" replace />} />

          {/* Auth */}
          <Route path="/login" element={
            token
              ? <Navigate to="/dashboard" replace />
              : firstRun
                ? <Navigate to="/setup" replace />
                : <LoginPage />
          } />

          {/* Protected App */}
          <Route path="/" element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="employees/*" element={<EmployeesPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="payroll" element={<PayrollPage />} />
            <Route path="leave" element={<LeavePage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to={token ? '/dashboard' : '/login'} replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
