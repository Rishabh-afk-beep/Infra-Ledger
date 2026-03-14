import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatCurrencyFromPaise } from '../../utils/formatCurrency'

export default function BudgetPieChart({ released = 0, remaining = 0 }) {
  const total = released + remaining
  const percent = total > 0 ? Math.round((released / total) * 100) : 0
  const data = [
    { name: 'Released', value: released, color: '#6366F1' },
    { name: 'Remaining', value: remaining, color: '#475569' },
  ]

  return (
    <div className="card p-5">
      <h3 className="mb-1 text-lg font-semibold">Budget Breakdown</h3>
      <p className="text-xs text-brand-muted">Released vs remaining allocation</p>
      <div className="h-64 min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240}>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={70} outerRadius={95} paddingAngle={2}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => formatCurrencyFromPaise(v)} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <p className="-mt-10 text-center text-sm text-brand-muted">{percent}% Released</p>
      <div className="mt-5 flex items-center justify-center gap-4 text-xs text-brand-muted">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-brand-indigo" />Released</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-600" />Remaining</span>
      </div>
    </div>
  )
}
