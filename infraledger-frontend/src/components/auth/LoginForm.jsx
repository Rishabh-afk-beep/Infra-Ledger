import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROLES } from '../../constants/roles'

export default function LoginForm({ onSubmit, loading = false, mode = 'login' }) {
  const isRegister = mode === 'register'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState(ROLES.GOVERNMENT)
  const [displayName, setDisplayName] = useState('')
  const [organization, setOrganization] = useState('')

  return (
    <form
      className="card w-full p-6 sm:p-8"
      onSubmit={(event) => {
        event.preventDefault()
        if (isRegister) {
          onSubmit({
            email,
            password,
            role,
            display_name: displayName || null,
            organization: organization || null,
          })
          return
        }
        onSubmit({ email, password, role })
      }}
    >
      <h1 className="mb-1 text-3xl font-bold">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
      <p className="mb-7 text-lg text-brand-muted">
        {isRegister
          ? 'Register to access contractor or government workflows.'
          : 'Sign in to your dashboard'}
      </p>

      <label className="label">Account Type</label>
      <div className="mb-5 grid grid-cols-2 gap-3">
        <button
          type="button"
          className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
            role === ROLES.GOVERNMENT
              ? 'border-brand-indigo bg-brand-indigo text-white'
              : 'border-brand-border bg-slate-900/70 text-brand-muted hover:bg-slate-800/80'
          }`}
          onClick={() => setRole(ROLES.GOVERNMENT)}
        >
          Government
        </button>
        <button
          type="button"
          className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
            role === ROLES.CONTRACTOR
              ? 'border-brand-indigo bg-brand-indigo text-white'
              : 'border-brand-border bg-slate-900/70 text-brand-muted hover:bg-slate-800/80'
          }`}
          onClick={() => setRole(ROLES.CONTRACTOR)}
        >
          Contractor
        </button>
      </div>

      <label className="label" htmlFor="email">Email Address</label>
      <input
        id="email"
        type="email"
        className="input mb-4 h-12 rounded-xl"
        placeholder={role === ROLES.GOVERNMENT ? 'gov@india.in' : 'contractor@lt.com'}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />

      <label className="label" htmlFor="password">Password</label>
      <input
        id="password"
        type="password"
        className="input mb-5 h-12 rounded-xl"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
      />

      {isRegister ? (
        <>
          <label className="label" htmlFor="display-name">Display Name</label>
          <input
            id="display-name"
            type="text"
            className="input mb-4 h-12 rounded-xl"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />

          <label className="label" htmlFor="organization">Organization</label>
          <input
            id="organization"
            type="text"
            className="input mb-5 h-12 rounded-xl"
            value={organization}
            onChange={(event) => setOrganization(event.target.value)}
          />
        </>
      ) : null}

      <button type="submit" className="btn-primary h-12 w-full rounded-xl text-lg" disabled={loading}>
        {loading ? (isRegister ? 'Creating account...' : 'Signing in...') : (isRegister ? 'Create Account' : 'Sign In')}
      </button>

      <div className="my-6 flex items-center gap-3 text-sm text-brand-muted">
        <div className="h-px flex-1 bg-brand-border" />
        <span>Citizen Access</span>
        <div className="h-px flex-1 bg-brand-border" />
      </div>

      <Link
        className="btn-secondary inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border-brand-border bg-transparent text-base"
        to="/dashboard"
      >
        View Public Dashboard
        <ArrowRight className="h-4 w-4" />
      </Link>

      <p className="mt-5 text-center text-sm text-brand-muted">
        {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
        <Link className="font-semibold text-brand-indigo hover:underline" to={isRegister ? '/login' : '/register'}>
          {isRegister ? 'Sign In' : 'Register'}
        </Link>
      </p>
    </form>
  )
}
