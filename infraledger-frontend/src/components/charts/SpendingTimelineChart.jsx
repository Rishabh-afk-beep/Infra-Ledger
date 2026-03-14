import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCurrencyShortFromPaise } from '../../utils/formatCurrency'

export default function SpendingTimelineChart({ data = [] }) {
  return (
    <div className="card p-5">
      <h3 className="mb-1 text-lg font-semibold">Spending Timeline</h3>
      <p className="text-xs text-brand-muted">Cumulative fund release progression</p>
      <div className="h-64 min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240}>
          <AreaChart data={data}>
            <defs>
              <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366F1" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
            <XAxis dataKey="label" stroke="#94A3B8" />
            <YAxis stroke="#94A3B8" tickFormatter={(v) => formatCurrencyShortFromPaise(v)} />
            <Tooltip formatter={(v) => formatCurrencyShortFromPaise(v)} />
            <Area type="monotone" dataKey="amount" stroke="#6366F1" fill="url(#spendGrad)" />
            <Line type="monotone" dataKey="amount" stroke="#6366F1" dot={{ r: 3 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
