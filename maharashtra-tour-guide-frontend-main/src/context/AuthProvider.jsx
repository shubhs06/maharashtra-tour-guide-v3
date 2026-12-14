import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, TOKEN_KEY } from '../lib/api'
import { AuthContext } from './AuthContext'

const USER_KEY = 'mtg_user'

const toUser = (u) => ({ id: u.id ?? u._id, name: u.name, email: u.email, role: u.role })

function readCachedUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY))
  } catch {
    return null
  }
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export function AuthProvider({ children }) {
  const hasToken = Boolean(localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState(hasToken ? readCachedUser() : null)
  // "loading" only while we double-check a saved login with the server
  const [status, setStatus] = useState(hasToken ? 'loading' : 'ready')

  const saveSession = useCallback(({ token, user: u }) => {
    const normalized = toUser(u)
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(normalized))
    setUser(normalized)
    setStatus('ready')
    return normalized
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setUser(null)
    setStatus('ready')
  }, [])

  // On first load, confirm a saved login is still valid (token not expired, account not deactivated)
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return undefined
    const controller = new AbortController()
    api.auth
      .me(controller.signal)
      .then((me) => {
        const normalized = toUser(me)
        localStorage.setItem(USER_KEY, JSON.stringify(normalized))
        setUser(normalized)
        setStatus('ready')
      })
      .catch((err) => {
        if (err.code === 'ERR_CANCELED') return
        if (err.response?.status === 401) logout()
        else setStatus('ready') // server unreachable: keep the saved login and carry on
      })
    return () => controller.abort()
  }, [logout])

  // The API client fires this when any request comes back 401 while logged in
  useEffect(() => {
    window.addEventListener('auth:expired', logout)
    return () => window.removeEventListener('auth:expired', logout)
  }, [logout])

  const login = useCallback(async (email, password) => saveSession(await api.auth.login({ email, password })), [saveSession])
  const register = useCallback(async (body) => saveSession(await api.auth.register(body)), [saveSession])

  const value = useMemo(
    () => ({ user, status, isAuthenticated: Boolean(user), login, register, logout }),
    [user, status, login, register, logout]
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
