import { create } from 'zustand'

interface SessionUser {
  userId: string
  username: string
  fullName: string
  role: 'ADMIN' | 'HR_MANAGER' | 'ACCOUNTANT'
}

interface AuthStore {
  token: string | null
  user: SessionUser | null
  dbPassphrase: string | null
  isDbInitialized: boolean
  selectedCompanyId: string
  setToken: (token: string, user: SessionUser) => void
  setDbPassphrase: (p: string) => void
  setDbInitialized: (v: boolean) => void
  setSelectedCompanyId: (id: string) => void
  logout: () => void
}

export const useAuthStore = create<AuthStore>((set) => ({
  token: null,
  user: null,
  dbPassphrase: null,
  isDbInitialized: false,
  selectedCompanyId: 'ALL',
  setToken: (token, user) => set({ token, user }),
  setDbPassphrase: (dbPassphrase) => set({ dbPassphrase }),
  setDbInitialized: (isDbInitialized) => set({ isDbInitialized }),
  setSelectedCompanyId: (selectedCompanyId) => set({ selectedCompanyId }),
  logout: () => set({ token: null, user: null, selectedCompanyId: 'ALL' })
}))
