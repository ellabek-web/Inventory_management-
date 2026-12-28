import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api, type CurrentUser } from './api'

type AuthContextValue = {
  user: CurrentUser | null
  loading: boolean
  login: (email: string, password: string, businessName?: string) => Promise<void>
  registerTenant: (businessName: string, email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('inventory_access_token')
    if (!token) {
      setLoading(false)
      return
    }

    api.currentUser()
      .then(setUser)
      .catch(() => {
        localStorage.removeItem('inventory_access_token')
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      login: async (email, password, businessName) => {
        const response = await api.login(email, password, businessName)
        localStorage.setItem('inventory_access_token', response.accessToken)
        setUser(await api.currentUser())
      },
      registerTenant: async (businessName, email, password) => {
        const response = await api.registerTenant(businessName, email, password)
        localStorage.setItem('inventory_access_token', response.accessToken)
        setUser(await api.currentUser())
      },
      logout: () => {
        localStorage.removeItem('inventory_access_token')
        setUser(null)
      },
    }),
    [loading, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}

