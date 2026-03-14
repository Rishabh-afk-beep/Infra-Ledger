import { AlertTriangle, Landmark, ShieldAlert, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import ReleaseFundsModal from '../components/funds/ReleaseFundsModal'
import RiskBadge from '../components/ui/RiskBadge'
import useProjects from '../hooks/useProjects'
import { analyzeProject } from '../services/analyticsService'
import { releaseFunds } from '../services/fundService'
import { formatCurrencyFromPaise } from '../utils/formatCurrency'

function toShortName(value = '') {
  if (value.length <= 24) return value
  return `${value.slice(0, 24)}...`
}

function formatAnalyzedAt(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleString()
}

export default function GovernmentDashboardPage() {
  const { projects, loading, refetch } = useProjects()
  const [selectedProject, setSelectedProject] = useState(null)
  const [releasingFunds, setReleasingFunds] = useState(false)
  const [analyzingProjectId, setAnalyzingProjectId] = useState(null)
  const [analysisRefreshStarted, setAnalysisRefreshStarted] = useState(false)

  const metrics = useMemo(() => {
    const totalBudgetPaise = projects.reduce((sum, item) => sum + (item.total_budget_paise || 0), 0)
    const releasedPaise = projects.reduce((sum, item) => sum + (item.funds_released_paise || 0), 0)
    const activeProjects = projects.filter((item) => item.status === 'active').length
    const highRisk = projects.filter((item) => item.risk_level === 'high').length
    return {
      totalProjects: projects.length,
      totalBudgetPaise,
      releasedPaise,
      activeProjects,
      highRisk,
    }
  }, [projects])

  const sortedProjects = useMemo(() => {
    const riskPriority = { high: 0, medium: 1, normal: 2 }
    return [...projects].sort((left, right) => {
      const leftPriority = riskPriority[left.risk_level || 'normal'] ?? 3
      const rightPriority = riskPriority[right.risk_level || 'normal'] ?? 3
      if (leftPriority !== rightPriority) {
        return leftPriority - rightPriority
      }

      const scoreDelta = (right.risk_score || 0) - (left.risk_score || 0)
      if (scoreDelta !== 0) {
        return scoreDelta
      }

      const rightTime = new Date(right.created_at || right.start_date || 0).getTime()
      const leftTime = new Date(left.created_at || left.start_date || 0).getTime()
      return rightTime - leftTime
    })
  }, [projects])

  useEffect(() => {
    const refreshMissingRisk = async () => {
      if (loading || analysisRefreshStarted || !projects.length) return
      const pending = projects.filter((item) => typeof item.risk_score !== 'number').slice(0, 12)
      if (!pending.length) return

      setAnalysisRefreshStarted(true)
      await Promise.allSettled(pending.map((item) => analyzeProject(item.project_id)))
      await refetch()
    }

    refreshMissingRisk()
  }, [projects, loading, analysisRefreshStarted, refetch])

  const topRiskProject = useMemo(() => {
    const highRiskProjects = projects.filter((item) => item.risk_level === 'high')
    if (!highRiskProjects.length) return null
    return highRiskProjects.sort((a, b) => (b.risk_score || 0) - (a.risk_score || 0))[0]
  }, [projects])

  const onReleaseFunds = async (payload) => {
    if (!selectedProject) return
    try {
      setReleasingFunds(true)
      await releaseFunds(selectedProject.project_id, payload)
      toast.success('Funds released successfully')
      setSelectedProject(null)
      await refetch()
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Failed to release funds')
    } finally {
      setReleasingFunds(false)
    }
  }

  const onAnalyzeProject = async (projectId) => {
    try {
      setAnalyzingProjectId(projectId)
      await analyzeProject(projectId)
      toast.success('Analysis updated')
      await refetch()
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Failed to analyze project')
    } finally {
      setAnalyzingProjectId(null)
    }
  }

  if (loading) {
    return <div className="p-4 text-sm text-brand-muted">Loading government dashboard...</div>
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <section className="card flex flex-wrap items-center justify-between gap-4 p-6 md:p-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">Governance Console</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Government Overview</h1>
          <p className="mt-2 text-base text-brand-muted md:text-lg">Monitor state infrastructure spending and AI-led risk signals in one place.</p>
        </div>
        <Link className="btn-primary px-5 py-3" to="/gov/projects/new">+ New Project</Link>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <article className="card p-5">
          <Landmark className="mb-3 h-6 w-6 text-brand-indigo" />
          <p className="text-sm text-brand-muted">Total Projects</p>
          <p className="text-3xl font-bold">{metrics.totalProjects}</p>
        </article>
        <article className="card p-5">
          <Wallet className="mb-3 h-6 w-6 text-emerald-400" />
          <p className="text-sm text-brand-muted">Budget Allocated</p>
          <p className="text-2xl font-bold">{formatCurrencyFromPaise(metrics.totalBudgetPaise)}</p>
        </article>
        <article className="card p-5">
          <Wallet className="mb-3 h-6 w-6 text-blue-400" />
          <p className="text-sm text-brand-muted">Funds Released</p>
          <p className="text-2xl font-bold">{formatCurrencyFromPaise(metrics.releasedPaise)}</p>
        </article>
        <article className="card p-5">
          <AlertTriangle className="mb-3 h-6 w-6 text-amber-400" />
          <p className="text-sm text-brand-muted">Active Projects</p>
          <p className="text-3xl font-bold">{metrics.activeProjects}</p>
        </article>
        <article className="card p-5">
          <ShieldAlert className="mb-3 h-6 w-6 text-red-400" />
          <p className="text-sm text-brand-muted">High Risk Alerts</p>
          <p className="text-3xl font-bold">{metrics.highRisk}</p>
        </article>
      </section>

      <section className="grid gap-6 xl:grid-cols-3">
        <div className="card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-brand-border p-5">
            <h2 className="text-xl font-semibold md:text-2xl">Active Projects</h2>
            <span className="text-sm text-brand-indigo">View All</span>
          </div>
          <div className="overflow-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead className="border-b border-brand-border text-xs uppercase tracking-wider text-brand-muted">
                <tr>
                  <th className="px-5 py-4">Project Name</th>
                  <th className="px-5 py-4">Contractor</th>
                  <th className="px-5 py-4">Progress</th>
                  <th className="px-5 py-4">Risk</th>
                  <th className="px-5 py-4">Last Analyzed</th>
                  <th className="px-5 py-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedProjects.length ? (
                  sortedProjects.slice(0, 8).map((project) => {
                    const completion = Math.max(0, Math.min(100, Number(project.completion_percentage || 0)))
                    return (
                      <tr key={project.project_id} className="border-b border-slate-800/80 hover:bg-slate-900/40">
                        <td className="px-5 py-4 font-semibold">{toShortName(project.name)}</td>
                        <td className="px-5 py-4 text-brand-muted">{project.contractor_id || '-'}</td>
                        <td className="px-5 py-4">
                          <div className="w-44">
                            <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                              <div className="h-full rounded-full bg-brand-indigo" style={{ width: `${completion}%` }} />
                            </div>
                            <p className="mt-1 text-xs text-brand-muted">{completion}%</p>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <RiskBadge level={project.risk_level || 'normal'} score={project.risk_score} />
                        </td>
                        <td className="px-5 py-4 text-xs text-brand-muted">{formatAnalyzedAt(project.last_analyzed_at)}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <button className="text-brand-indigo hover:underline" onClick={() => setSelectedProject(project)}>Release</button>
                            <button
                              className="text-brand-indigo hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                              onClick={() => onAnalyzeProject(project.project_id)}
                              disabled={analyzingProjectId === project.project_id}
                            >
                              {analyzingProjectId === project.project_id ? 'Analyzing...' : 'Analyze now'}
                            </button>
                            <Link className="text-brand-indigo hover:underline" to={`/project/${project.project_id}`}>Details</Link>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td className="px-5 py-6 text-brand-muted" colSpan={6}>No projects yet. Create your first project.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="card border border-red-500/40 bg-red-500/5 p-5">
          <h2 className="mb-4 text-xl font-semibold text-red-300">AI Fraud Alerts</h2>
          {topRiskProject ? (
            <div className="space-y-3">
              <p className="text-lg font-semibold">{topRiskProject.name}</p>
              <p className="text-sm text-brand-muted">
                High variance detected between released funds and reported progress. Verification recommended.
              </p>
              <p className="inline-flex rounded-md bg-red-500/20 px-3 py-1 text-sm font-semibold text-red-300">
                Score: {typeof topRiskProject.risk_score === 'number' ? topRiskProject.risk_score.toFixed(2) : 'N/A'}
              </p>
              <div>
                <Link className="text-brand-indigo hover:underline" to={`/project/${topRiskProject.project_id}`}>Review Case</Link>
              </div>
            </div>
          ) : (
            <p className="text-sm text-brand-muted">No high-risk alerts right now.</p>
          )}
        </aside>
      </section>

      <ReleaseFundsModal
        open={Boolean(selectedProject)}
        onClose={() => setSelectedProject(null)}
        project={selectedProject}
        onSubmit={onReleaseFunds}
        loading={releasingFunds}
      />
    </div>
  )
}
