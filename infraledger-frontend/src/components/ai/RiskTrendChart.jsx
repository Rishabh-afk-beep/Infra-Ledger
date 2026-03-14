import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

function trendLabel(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return `${date.getMonth() + 1}/${date.getDate()}`
}

export default function RiskTrendChart({ data = [] }) {
  const chartData = data.map((item) => ({
    ...item,
    risk_score_pct: Math.round(Number(item.risk_score || 0) * 100),
    x: trendLabel(item.analyzed_at),
  }))

  return (
    <div className="card p-4">
      <h3 className="text-base font-semibold">Risk Trend</h3>
      <p className="mt-1 text-xs text-brand-muted">Last 10 analyses</p>
      <div className="mt-3 h-56 min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
          <LineChart data={chartData}>
            <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
            <XAxis dataKey="x" stroke="#94A3B8" />
            <YAxis stroke="#94A3B8" domain={[0, 100]} tickFormatter={(value) => `${value}%`} />
            <Tooltip formatter={(value) => `${value}%`} />
            <Line type="monotone" dataKey="risk_score_pct" stroke="#6366F1" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
