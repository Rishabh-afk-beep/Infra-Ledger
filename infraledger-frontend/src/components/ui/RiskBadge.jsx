import { CheckCircle2 } from 'lucide-react'
import { getRiskColor, getRiskLabel, RISK_ICON_BY_LEVEL } from '../../utils/riskHelpers'

export default function RiskBadge({ level = 'normal', score }) {
  const Icon = RISK_ICON_BY_LEVEL[level] || CheckCircle2
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold ${getRiskColor(level)}`}>
      {level === 'high' ? <span className="h-2 w-2 animate-pulse rounded-full bg-red-400" /> : null}
      <Icon className="h-3.5 w-3.5" />
      {getRiskLabel(level)}
      {typeof score === 'number' ? ` (${score.toFixed(2)})` : ''}
    </span>
  )
}
