import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export default function ShapImportanceChart({ shapImportance = {} }) {
  const entries = Object.entries(shapImportance || {})
    .map(([feature, value]) => ({
      feature,
      value: Number(value || 0),
    }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 7)

  if (!entries.length) {
    return (
      <div className="card p-4">
        <h3 className="text-base font-semibold">Top AI Feature Importance</h3>
        <p className="mt-2 text-sm text-brand-muted">Feature-level importance is not available for this analysis.</p>
      </div>
    )
  }

  return (
    <div className="card p-4">
      <h3 className="text-base font-semibold">Top AI Feature Importance</h3>
      <div className="mt-3 h-64 min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
          <BarChart data={entries} layout="vertical" margin={{ left: 16, right: 16 }}>
            <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
            <XAxis type="number" stroke="#94A3B8" />
            <YAxis type="category" dataKey="feature" stroke="#94A3B8" width={130} />
            <Tooltip formatter={(value) => Number(value).toFixed(4)} />
            <Bar dataKey="value" fill="#6366F1" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
