import RiskBadge from '../ui/RiskBadge'

export default function RiskExplanationCard({ analysis }) {
  if (!analysis) {
    return (
      <div className="card p-4">
        <h3 className="text-base font-semibold">AI Explanation</h3>
        <p className="mt-2 text-sm text-brand-muted">No analysis available yet. Run Analyze now to generate AI insights.</p>
      </div>
    )
  }

  const triggeredRules = analysis.triggered_rules || []

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">AI Explanation</h3>
        <RiskBadge level={analysis.risk_level || 'normal'} score={analysis.risk_score} />
      </div>
      <p className="mt-3 text-sm text-brand-muted">{analysis.explanation || 'No explanation generated.'}</p>
      {triggeredRules.length ? (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">Triggered Rules</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {triggeredRules.map((rule) => (
              <span key={rule} className="rounded-full border border-brand-border bg-slate-800/50 px-2 py-1 text-xs text-brand-text">
                {rule}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
