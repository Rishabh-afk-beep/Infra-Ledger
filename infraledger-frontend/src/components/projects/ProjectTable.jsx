import { Link } from 'react-router-dom'
import { formatCurrencyFromPaise } from '../../utils/formatCurrency'
import RiskBadge from '../ui/RiskBadge'

export default function ProjectTable({ projects = [], onReleaseFunds }) {
  return (
    <div className="card overflow-auto">
      <table className="w-full min-w-[860px] text-left text-sm">
        <thead className="border-b border-brand-border text-brand-muted">
          <tr>
            <th className="px-4 py-3">Name</th>
            <th className="px-4 py-3">Budget</th>
            <th className="px-4 py-3">Released</th>
            <th className="px-4 py-3">Completion</th>
            <th className="px-4 py-3">Contractor</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Risk</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((item) => (
            <tr key={item.project_id} className="border-b border-slate-800/80">
              <td className="px-4 py-3">{item.name}</td>
              <td className="px-4 py-3">{formatCurrencyFromPaise(item.total_budget_paise)}</td>
              <td className="px-4 py-3">{formatCurrencyFromPaise(item.funds_released_paise)}</td>
              <td className="px-4 py-3">{item.completion_percentage || 0}%</td>
              <td className="px-4 py-3">{item.contractor_id || '-'}</td>
              <td className="px-4 py-3 capitalize">{item.status || '-'}</td>
              <td className="px-4 py-3"><RiskBadge level={item.risk_level || 'normal'} score={item.risk_score} /></td>
              <td className="px-4 py-3">
                <div className="flex gap-2">
                  <button className="btn-secondary" onClick={() => onReleaseFunds(item)}>Release Funds</button>
                  <Link className="btn-primary" to={`/project/${item.project_id}`}>View</Link>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
