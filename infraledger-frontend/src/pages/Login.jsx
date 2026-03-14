import { useState } from 'react'
import { CheckCircle2, Layers3, Moon, Sun } from 'lucide-react'
import toast from 'react-hot-toast'
import { Link, Navigate, useLocation } from 'react-router-dom'
import LoginForm from '../components/auth/LoginForm'
import useAuth from '../hooks/useAuth'
import useTheme from '../hooks/useTheme'
import { ROLES } from '../constants/roles'

export default function LoginPage() {
  const { currentUser, userRole, loading, login, register } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [submitting, setSubmitting] = useState(false)
  const { pathname } = useLocation()
  const isRegister = pathname === '/register'

  if (!loading && currentUser && userRole) {
    return <Navigate to="/dashboard" replace />
  }

  const handleSubmit = async (payload) => {
    try {
      setSubmitting(true)
      if (isRegister) {
        await register({
          email: payload.email,
          password: payload.password,
          role: payload.role || ROLES.CONTRACTOR,
          display_name: payload.display_name,
          organization: payload.organization,
        })
        toast.success('Registered successfully')
      } else {
        await login(payload.email, payload.password, payload.role)
        toast.success('Logged in successfully')
      }
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || (isRegister ? 'Registration failed' : 'Login failed'))
    } finally {
      setSubmitting(false)
    }
  }

  const highlights = [
    'Track fund releases in real-time on public ledger',
    'AI-powered fraud and anomaly detection',
    'Immutable blockchain transparency via Polygon',
  ]

  return (
    <div className="relative min-h-screen overflow-hidden bg-brand-bg">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(99,102,241,0.2),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(14,165,233,0.12),transparent_35%)]" />

      <div className="absolute right-4 top-4 z-10">
        <button className="btn-secondary inline-flex items-center gap-2" onClick={toggleTheme}>
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>
      </div>

      <div className="relative mx-auto grid min-h-screen w-full max-w-[1400px] lg:grid-cols-2">
        <section className="hidden border-r border-brand-border px-10 py-12 lg:flex lg:flex-col">
          <div className="inline-flex w-fit items-center gap-3 rounded-xl border border-brand-border bg-brand-card/70 px-4 py-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-indigo/30 text-brand-indigo">
              <Layers3 className="h-5 w-5" />
            </span>
            <span className="text-4xl font-bold tracking-tight">
              Infra<span className="text-brand-indigo">Ledger</span>
            </span>
          </div>

          <div className="mt-16 max-w-xl">
            <h1 className="text-6xl font-bold leading-tight tracking-tight text-brand-text">
              Transparent Infrastructure.
            </h1>
            <h2 className="mt-2 text-6xl font-bold leading-tight tracking-tight text-brand-muted/90">
              Accountable Government.
            </h2>

            <ul className="mt-12 space-y-6">
              {highlights.map((item) => (
                <li key={item} className="flex items-center gap-3 text-3xl font-medium text-brand-text/95">
                  <CheckCircle2 className="h-7 w-7 text-brand-indigo" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-auto text-xl text-brand-muted">© 2026 InfraLedger Initiative.</p>
        </section>

        <section className="flex items-center justify-center px-4 py-8 sm:px-8 lg:px-16">
          <div className="w-full max-w-xl">
            <LoginForm onSubmit={handleSubmit} loading={submitting} mode={isRegister ? 'register' : 'login'} />
            <p className="mt-6 text-center text-xs text-brand-muted lg:hidden">
              <Link className="hover:text-brand-text" to="/dashboard">Explore Public Dashboard</Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
