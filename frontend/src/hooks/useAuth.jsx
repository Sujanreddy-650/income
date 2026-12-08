import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { authAPI } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('invoicepilot_user')
      return cached ? JSON.parse(cached) : null
    } catch {
      return null
    }
  })
  const [token, setToken] = useState(() => localStorage.getItem('invoicepilot_token'))
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('invoicepilot_token')))

  const clearSession = useCallback(() => {
    localStorage.removeItem('invoicepilot_token')
    localStorage.removeItem('invoicepilot_user')
    setToken(null)
    setUser(null)
  }, [])

  const fetchMe = useCallback(async () => {
    if (!localStorage.getItem('invoicepilot_token')) {
      setLoading(false)
      return
    }
    try {
      const res = await authAPI.me()
      setUser(res.data)
      localStorage.setItem('invoicepilot_user', JSON.stringify(res.data))
    } catch {
      clearSession()
    } finally {
      setLoading(false)
    }
  }, [clearSession])

  useEffect(() => {
    fetchMe()
  }, [fetchMe])

  useEffect(() => {
    const handler = () => clearSession()
    window.addEventListener('auth:unauthorized', handler)
    return () => window.removeEventListener('auth:unauthorized', handler)
  }, [clearSession])

  const login = async (email, password) => {
    const res = await authAPI.login({ email, password })
    const { access_token, user: userData } = res.data
    localStorage.setItem('invoicepilot_token', access_token)
    localStorage.setItem('invoicepilot_user', JSON.stringify(userData))
    setToken(access_token)
    setUser(userData)
    return userData
  }

  const register = async (payload) => {
    const res = await authAPI.register(payload)
    const { access_token, user: userData } = res.data
    localStorage.setItem('invoicepilot_token', access_token)
    localStorage.setItem('invoicepilot_user', JSON.stringify(userData))
    setToken(access_token)
    setUser(userData)
    return userData
  }

  const logout = async () => {
    try {
      await authAPI.logout()
    } catch {
      // ignore stateless logout errors
    } finally {
      clearSession()
    }
  }

  const refreshUser = async () => {
    await fetchMe()
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
