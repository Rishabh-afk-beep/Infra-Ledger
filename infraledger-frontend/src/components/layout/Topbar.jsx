import { LogOut, Menu, Moon, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROLES } from '../../constants/roles'
import useAuth from '../../hooks/useAuth'
import useTheme from '../../hooks/useTheme'

export default function Topbar({ title = 'Dashboard' }) {
  const { userRole, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const dashboardPath = userRole === ROLES.GOVERNMENT
    ? '/gov/dashboard'
    : userRole === ROLES.CONTRACTOR
      ? '/contractor/dashboard'
      : '/dashboard'

  return (
    <header className="sticky top-0 z-20 border-b border-brand-border bg-brand-bg/85 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1680px] items-center justify-between px-4 py-3 md:px-6">
      <div className="flex items-center gap-2">
        <button className="btn-secondary md:hidden" aria-label="Open menu">
          <Menu className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-lg font-bold tracking-tight md:text-xl">{title}</h1>
          <p className="hidden text-xs text-brand-muted sm:block">Transparent infrastructure monitoring</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button className="btn-secondary inline-flex items-center gap-2" onClick={toggleTheme}>
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
        <span className="rounded-lg border border-brand-border bg-brand-card/70 px-2.5 py-1 text-xs font-semibold uppercase text-brand-muted">
          {userRole || 'public'}
        </span>
        <Link className="btn-secondary hidden sm:inline-flex" to={dashboardPath}>Dashboard</Link>
        {userRole ? (
          <button className="btn-secondary inline-flex items-center gap-2" onClick={logout}>
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        ) : null}
      </div>
      </div>
    </header>
  )
}
