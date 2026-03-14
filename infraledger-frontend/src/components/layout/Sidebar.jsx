import { BarChart3, FolderKanban, PlusCircle, ReceiptIndianRupee, ShieldAlert, Upload, User } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

const iconMap = {
  overview: BarChart3,
  projects: FolderKanban,
  create: PlusCircle,
  funds: ReceiptIndianRupee,
  alerts: ShieldAlert,
  upload: Upload,
  profile: User,
}

export default function Sidebar({ items = [] }) {
  const { pathname } = useLocation()
  return (
    <aside className="hidden w-72 shrink-0 border-r border-brand-border bg-slate-900/60 px-4 py-5 md:sticky md:top-[65px] md:block md:h-[calc(100vh-65px)] md:overflow-y-auto">
      <div className="mb-6 rounded-xl border border-brand-border bg-brand-card/70 p-4">
        <h2 className="text-2xl font-bold tracking-tight">InfraLedger</h2>
        <p className="mt-1 text-xs uppercase tracking-[0.16em] text-brand-muted">Citizen Dashboard</p>
      </div>

      <nav className="space-y-2">
        {items.map((item) => {
          const Icon = iconMap[item.icon] || FolderKanban
          const active = pathname === item.to
          const itemKey = item.key || `${item.to}-${item.label}`
          return (
            <Link
              key={itemKey}
              to={item.to}
              className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'border-brand-indigo/50 bg-brand-indigo/20 text-brand-text shadow-card'
                  : 'border-transparent text-brand-muted hover:border-brand-border hover:bg-slate-800/60 hover:text-brand-text'
              }`}
            >
              <span
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                  active
                    ? 'border-brand-indigo/60 bg-brand-indigo/30 text-brand-text'
                    : 'border-brand-border bg-slate-900/70 text-brand-muted group-hover:text-brand-text'
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
