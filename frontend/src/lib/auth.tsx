import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { api, setAuthToken, setUnauthorizedHandler, type Session } from './api'
import { KEYS, load, save } from './storage'

interface AuthState {
  session: Session | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState>({ session: null, login: async () => {}, logout: () => {} })

function validSession(): Session | null {
  const s = load<Session | null>(KEYS.session, null)
  if (!s || new Date(s.expiresAt).getTime() < Date.now()) return null
  return s
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => {
    const s = validSession()
    setAuthToken(s?.token ?? null)
    return s
  })

  const logout = useCallback(() => {
    setAuthToken(null)
    save(KEYS.session, null)
    setSession(null)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const s = await api.login(email, password)
    setAuthToken(s.token)
    save(KEYS.session, s)
    setSession(s)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const value = useMemo(() => ({ session, login, logout }), [session, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}

export function RequireStaff({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const location = useLocation()
  if (!session) return <Navigate to="/staff/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}
