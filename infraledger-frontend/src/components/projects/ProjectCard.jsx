import { Link } from 'react-router-dom'
import { formatCurrencyFromPaise } from '../../utils/formatCurrency'
import ProjectProgressBar from '../charts/ProjectProgressBar'
import RiskBadge from '../ui/RiskBadge'

function statusClass(status) {
  const value = (status || '').toLowerCase()
  if (value === 'completed') return 'bg-emerald-500/20 text-emerald-300'
  if (value === 'flagged') return 'bg-amber-500/20 text-amber-300'
  return 'bg-slate-600/40 text-slate-200'
}

export default function ProjectCard({ project }) {
  const completion = Math.round(project.completion_percentage || 0)
  const isDemo = Boolean(project.is_demo)

  return (
    <article className="card p-5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <h3 className="line-clamp-2 text-lg font-semibold leading-tight">{project.name}</h3>
        <span className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase ${statusClass(project.status)}`}>
          {project.status || 'active'}
        </span>
      </div>

      <p className="mb-3 text-sm text-brand-muted">{project.location || '-'}</p>
      <ProjectProgressBar released={project.funds_released_paise} total={project.total_budget_paise} />

      <div className="mt-4 grid gap-2 rounded-xl border border-brand-border bg-slate-900/40 p-3 text-xs">
        <p className="text-brand-muted">Released: <span className="text-brand-text">{formatCurrencyFromPaise(project.funds_released_paise)}</span></p>
        <p className="text-brand-muted">Budget: <span className="text-brand-text">{formatCurrencyFromPaise(project.total_budget_paise)}</span></p>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-slate-700/40 px-3 py-1 text-xs font-semibold">{completion}% complete</span>
        <RiskBadge level={project.risk_level || 'normal'} score={project.risk_score} />
      </div>

      {isDemo ? (
        <span className="btn-secondary mt-5 inline-flex w-full cursor-default justify-center opacity-90">
          Demo Project
        </span>
      ) : (
        <Link className="btn-primary mt-5 inline-flex w-full justify-center" to={`/project/${project.project_id}`}>
          Track Project
        </Link>
      )}
    </article>
  )
}
