export default function ProjectProgressBar({ released = 0, total = 1 }) {
  const percentage = Math.min(100, Math.round((released / Math.max(total, 1)) * 100))
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-brand-muted">
        <span>Funds Released</span>
        <span>{percentage}%</span>
      </div>
      <div className="h-2 w-full rounded bg-slate-700">
        <div className="h-2 rounded bg-brand-indigo transition-all duration-300" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  )
}
