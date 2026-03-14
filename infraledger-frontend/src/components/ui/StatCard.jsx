import LoadingSkeleton from './LoadingSkeleton'

export default function StatCard({ title, value, icon: Icon, trend, accentColor = 'text-brand-indigo', loading = false }) {
  return (
    <div className="card p-4">
      {loading ? (
        <>
          <LoadingSkeleton className="mb-3 h-5 w-1/2" />
          <LoadingSkeleton className="h-8 w-2/3" />
        </>
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-brand-muted">{title}</p>
            {Icon ? (
              <span className={`rounded-lg bg-slate-700/70 p-2 ${accentColor}`}>
                <Icon className="h-4 w-4" />
              </span>
            ) : null}
          </div>
          <p className="text-2xl font-bold tracking-tight">{value}</p>
          {trend ? <p className="mt-1 text-xs text-brand-muted">{trend}</p> : null}
        </>
      )}
    </div>
  )
}
