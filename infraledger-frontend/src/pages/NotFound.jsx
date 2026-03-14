import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(99,102,241,0.2),transparent_40%),radial-gradient(circle_at_80%_80%,rgba(14,165,233,0.12),transparent_35%)]" />
      <div className="card relative w-full max-w-xl space-y-4 p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">Error</p>
        <h1 className="text-5xl font-bold tracking-tight">404</h1>
        <p className="text-brand-muted">The page you requested was not found or may have been moved.</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link to="/dashboard" className="btn-primary">Go to Dashboard</Link>
          <Link to="/login" className="btn-secondary">Go to Login</Link>
        </div>
      </div>
    </div>
  )
}
