import { Navigate, Outlet, useLocation } from 'react-router-dom'
import useAuth from '../../hooks/useAuth'

export default function ProtectedRoute({ allowedRoles = [] }) {
  const { loading, currentUser, userRole } = useAuth()
  const location = useLocation()

  if (loading) {
    return <div className="p-6 text-sm text-brand-muted">Loading...</div>
  }

  if (!currentUser) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (allowedRoles.length && !allowedRoles.includes(userRole)) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
