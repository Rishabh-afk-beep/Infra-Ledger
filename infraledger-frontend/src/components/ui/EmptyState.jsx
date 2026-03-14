import { FolderOpen } from 'lucide-react'

export default function EmptyState({ title = 'No data found', description = 'Try adjusting filters.' }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-3 rounded-2xl p-10 text-center">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-xl border border-brand-border bg-slate-800/60">
        <FolderOpen className="h-7 w-7 text-brand-muted" />
      </span>
      <h3 className="text-xl font-semibold text-brand-text">{title}</h3>
      <p className="text-sm text-brand-muted">{description}</p>
    </div>
  )
}
