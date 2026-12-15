import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as api from './api'
import type { SignUpInput, User } from './types'

interface AuthValue {
  user: User | null
  /** True until we know whether someone is already logged in. */
  loading: boolean
  logIn: (email: string, password: string) => Promise<User>
  signUp: (input: SignUpInput) => Promise<User>
  logOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    api
      .getCurrentUser()
      .then((current) => {
        if (!cancelled) setUser(current)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const logIn = useCallback(async (email: string, password: string) => {
    const loggedIn = await api.logIn(email, password)
    setUser(loggedIn)
    return loggedIn
  }, [])

  const signUp = useCallback(async (input: SignUpInput) => {
    const created = await api.signUp(input)
    setUser(created)
    return created
  }, [])

  const logOut = useCallback(async () => {
    await api.logOut()
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, loading, logIn, signUp, logOut }), [user, loading, logIn, signUp, logOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}

/** Where each kind of account lands after logging in. */
export function homePathFor(user: User): string {
  return user.role === 'owner' ? '/owner' : '/bookings'
}
