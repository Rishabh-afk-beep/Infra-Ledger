import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react'

export const RISK_ICON_BY_LEVEL = {
  high: ShieldAlert,
  medium: AlertTriangle,
  normal: CheckCircle2,
}

export function getRiskColor(level) {
  if (level === 'high') return 'bg-red-500/15 text-red-400 border-red-500/30'
  if (level === 'medium') return 'bg-amber-500/15 text-amber-300 border-amber-500/30'
  return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
}

export function getRiskLabel(level) {
  if (level === 'high') return 'HIGH RISK'
  if (level === 'medium') return 'MEDIUM RISK'
  return 'NORMAL'
}

export function getRiskIcon(level) {
  return RISK_ICON_BY_LEVEL[level] || CheckCircle2
}
