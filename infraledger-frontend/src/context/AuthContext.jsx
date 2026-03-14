import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { configureApiInterceptors } from '../services/api'
import {
  auth,
  loginWithEmailPassword,
  registerCurrentUserProfile,
  registerWithEmailPassword,
  logoutUser,
  subscribeAuthChange,
  verifyCurrentUser,
} from '../services/authService'
import { ROLES } from '../constants/roles'

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const navigate = useNavigate()
  const [currentUser, setCurrentUser] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    configureApiInterceptors({
      tokenGetter: async () => {
        if (!auth.currentUser) return null
        return auth.currentUser.getIdToken()
      },
      unauthorizedHandler: () => {
        setUserRole(null)
        navigate('/login')
      },
    })
  }, [navigate])

  useEffect(() => {
    const unsub = subscribeAuthChange(async (user) => {
      setCurrentUser(user)
      if (!user) {
        setUserRole(null)
        setLoading(false)
        return
      }
      try {
        const profile = await verifyCurrentUser()
        setUserRole(profile?.role || ROLES.CITIZEN)
      } catch {
        setUserRole(null)
      } finally {
        setLoading(false)
      }
    })
    return unsub
  }, [])

  const login = useCallback(async (email, password, selectedRole) => {
    const intendedRole = selectedRole || ROLES.CONTRACTOR
    await loginWithEmailPassword(email, password)
    let profile = await verifyCurrentUser()
    let role = profile?.role || ROLES.CITIZEN

    if (role === ROLES.CITIZEN && (intendedRole === ROLES.GOVERNMENT || intendedRole === ROLES.CONTRACTOR)) {
      await registerCurrentUserProfile({ role: intendedRole })
      profile = await verifyCurrentUser()
      role = profile?.role || ROLES.CITIZEN
    }

    if (selectedRole && role !== selectedRole) {
      await logoutUser()
      throw new Error(`This account is registered as ${role}. Please select ${role} or use the correct account.`)
    }

    setUserRole(role)
    if (role === ROLES.GOVERNMENT) navigate('/gov/dashboard')
    else if (role === ROLES.CONTRACTOR) navigate('/contractor/dashboard')
    else navigate('/dashboard')
  }, [navigate])

  const register = useCallback(async ({ email, password, role, display_name, organization }) => {
    await registerWithEmailPassword(email, password)
    await registerCurrentUserProfile({ role, display_name, organization })
    const profile = await verifyCurrentUser()
    const nextRole = profile?.role || ROLES.CITIZEN
    setUserRole(nextRole)
    if (nextRole === ROLES.GOVERNMENT) navigate('/gov/dashboard')
    else if (nextRole === ROLES.CONTRACTOR) navigate('/contractor/dashboard')
    else navigate('/dashboard')
  }, [navigate])

  const logout = useCallback(async () => {
    await logoutUser()
    setUserRole(null)
    toast.success('Logged out successfully')
    navigate('/login')
  }, [navigate])

  const value = useMemo(
    () => ({ currentUser, userRole, loading, login, register, logout }),
    [currentUser, userRole, loading, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
