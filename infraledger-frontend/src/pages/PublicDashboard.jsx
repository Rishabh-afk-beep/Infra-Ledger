import { Activity, CheckCircle2, FolderKanban, Search, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import BudgetPieChart from '../components/charts/BudgetPieChart'
import ProjectCard from '../components/projects/ProjectCard'
import EmptyState from '../components/ui/EmptyState'
import useAuth from '../hooks/useAuth'
import { getProjects } from '../services/projectService'
import { formatCurrencyFromPaise } from '../utils/formatCurrency'

const PAGE_SIZE = 12

const DEMO_PROJECTS = [
  {
    project_id: 'demo-nh48-bangalore-chennai',
    name: 'NH-48 Bangalore-Chennai Expressway Widening',
    status: 'flagged',
    location: 'Hosur - Krishnagiri, Tamil Nadu',
    total_budget_paise: 8_500_000_000,
    funds_released_paise: 7_225_000_000,
    completion_percentage: 38,
    risk_level: 'high',
    risk_score: 0.91,
    is_demo: true,
  },
  {
    project_id: 'demo-pune-metro-hinjewadi',
    name: 'Pune Metro Phase 2 – Hinjewadi Extension',
    status: 'active',
    location: 'Hinjewadi, Pune, Maharashtra',
    total_budget_paise: 42_000_000_000,
    funds_released_paise: 16_800_000_000,
    completion_percentage: 52,
    risk_level: 'normal',
    risk_score: 0.22,
    is_demo: true,
  },
  {
    project_id: 'demo-varanasi-water-network',
    name: 'Varanasi Smart City Water Distribution Network',
    status: 'active',
    location: 'Varanasi, Uttar Pradesh',
    total_budget_paise: 1_850_000_000,
    funds_released_paise: 740_000_000,
    completion_percentage: 41,
    risk_level: 'medium',
    risk_score: 0.57,
    is_demo: true,
  },
  {
    project_id: 'demo-navi-mumbai-airport-terminal',
    name: 'Navi Mumbai Airport Terminal Construction',
    status: 'active',
    location: 'Ulwe, Navi Mumbai, Maharashtra',
    total_budget_paise: 79_000_000_000,
    funds_released_paise: 29_400_000_000,
    completion_percentage: 31,
    risk_level: 'normal',
    risk_score: 0.29,
    is_demo: true,
  },
  {
    project_id: 'demo-rajasthan-solar-bhadla',
    name: 'Rajasthan Solar Park - 500MW Bhadla Expansion',
    status: 'completed',
    location: 'Bhadla, Phalodi, Rajasthan',
    total_budget_paise: 2_500_000_000,
    funds_released_paise: 2_500_000_000,
    completion_percentage: 100,
    risk_level: 'normal',
    risk_score: 0.16,
    is_demo: true,
  },
  {
    project_id: 'demo-delhi-meerut-expressway',
    name: 'Delhi-Meerut Expressway Service Road Development',
    status: 'active',
    location: 'Delhi - Meerut, Uttar Pradesh',
    total_budget_paise: 1_275_000_000,
    funds_released_paise: 255_000_000,
    completion_percentage: 22,
    risk_level: 'normal',
    risk_score: 0.31,
    is_demo: true,
  },
]

const DEMO_BUDGET_CEILING = DEMO_PROJECTS.reduce((max, item) => Math.max(max, Number(item.total_budget_paise || 0)), 0)

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

export default function PublicDashboardPage() {
  const { userRole } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [page, setPage] = useState(1)
  const [hasNext, setHasNext] = useState(false)
  const [totalProjects, setTotalProjects] = useState(0)
  const initialStatus = searchParams.get('status') || 'all'
  const [statusFilter, setStatusFilter] = useState(['all', 'active', 'completed', 'flagged'].includes(initialStatus) ? initialStatus : 'all')
  const [locationFilter, setLocationFilter] = useState(searchParams.get('location') || '')
  const [budgetMin, setBudgetMin] = useState(0)
  const [budgetMax, setBudgetMax] = useState(0)
  const [budgetCeiling, setBudgetCeiling] = useState(0)
  const [budgetInitialized, setBudgetInitialized] = useState(false)
  const [queryHydrated, setQueryHydrated] = useState(false)
  const loadMoreRef = useRef(null)

  useEffect(() => {
    const loadFirst = async () => {
      try {
        setLoading(true)
        const payload = await getProjects({ page: 1, limit: PAGE_SIZE, sort_by: 'date', sort_order: 'desc' })
        const firstPage = payload?.data || []
        setProjects(firstPage)
        setPage(1)
        setHasNext(Boolean(payload?.pagination?.has_next))
        setTotalProjects(payload?.pagination?.total || firstPage.length)

        const nextCeiling = firstPage.reduce((max, item) => Math.max(max, Number(item.total_budget_paise || 0)), 0)
        const effectiveCeiling = Math.max(nextCeiling, DEMO_BUDGET_CEILING)
        setBudgetCeiling(effectiveCeiling)

        const queryMin = Number(searchParams.get('budgetMin'))
        const queryMax = Number(searchParams.get('budgetMax'))
        const safeMin = Number.isFinite(queryMin) ? clamp(queryMin, 0, effectiveCeiling) : 0
        const safeMax = Number.isFinite(queryMax) ? clamp(queryMax, safeMin, effectiveCeiling) : effectiveCeiling
        setBudgetMin(safeMin)
        setBudgetMax(safeMax)
        setBudgetInitialized(true)
        setQueryHydrated(true)
      } catch {
        setProjects([])
      } finally {
        setLoading(false)
      }
    }

    loadFirst()
  }, [])

  useEffect(() => {
    if (!queryHydrated) return

    const next = new URLSearchParams()
    if (statusFilter !== 'all') next.set('status', statusFilter)
    if (locationFilter.trim()) next.set('location', locationFilter.trim())
    if (budgetMin > 0) next.set('budgetMin', String(Math.round(budgetMin)))
    if (budgetMax < budgetCeiling) next.set('budgetMax', String(Math.round(budgetMax)))

    const current = searchParams.toString()
    const target = next.toString()
    if (current !== target) {
      setSearchParams(next, { replace: true })
    }
  }, [statusFilter, locationFilter, budgetMin, budgetMax, budgetCeiling, queryHydrated, searchParams, setSearchParams])

  useEffect(() => {
    if (!hasNext || loadingMore || loading) return

    const target = loadMoreRef.current
    if (!target) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return
        setLoadingMore(true)
        const nextPage = page + 1
        getProjects({ page: nextPage, limit: PAGE_SIZE, sort_by: 'date', sort_order: 'desc' })
          .then((payload) => {
            const incoming = payload?.data || []
            setProjects((prev) => {
              const map = new Map(prev.map((item) => [item.project_id, item]))
              incoming.forEach((item) => map.set(item.project_id, item))
              return Array.from(map.values())
            })
            setPage(nextPage)
            setHasNext(Boolean(payload?.pagination?.has_next))
            setTotalProjects(payload?.pagination?.total || 0)
            const incomingMax = incoming.reduce((max, item) => Math.max(max, Number(item.total_budget_paise || 0)), 0)
            setBudgetCeiling((prev) => {
              const next = Math.max(prev, incomingMax, DEMO_BUDGET_CEILING)
              if (!budgetInitialized) {
                setBudgetMin(0)
                setBudgetMax(next)
                setBudgetInitialized(true)
              } else {
                setBudgetMax((currentMax) => clamp(currentMax || next, 0, next))
              }
              return next
            })
          })
          .finally(() => setLoadingMore(false))
      },
      { rootMargin: '240px' },
    )

    observer.observe(target)
    return () => observer.disconnect()
  }, [page, hasNext, loadingMore, loading, budgetInitialized])

  const mergedProjects = useMemo(() => {
    const existing = new Set(projects.map((item) => item.project_id))
    const demosToAdd = DEMO_PROJECTS.filter((item) => !existing.has(item.project_id))
    return [...projects, ...demosToAdd]
  }, [projects])

  const filteredProjects = useMemo(() => {
    const keyword = locationFilter.trim().toLowerCase()
    return mergedProjects.filter((item) => {
      const statusMatches = statusFilter === 'all' || item.status === statusFilter
      const haystack = `${item.location || ''} ${item.name || ''}`.toLowerCase()
      const locationMatches = !keyword || haystack.includes(keyword)
      const budget = Number(item.total_budget_paise || 0)
      const budgetMatches = budget >= budgetMin && budget <= budgetMax
      return statusMatches && locationMatches && budgetMatches
    })
  }, [mergedProjects, statusFilter, locationFilter, budgetMin, budgetMax])

  const metrics = useMemo(() => {
    const total = filteredProjects.length
    const highRisk = filteredProjects.filter((item) => item.risk_level === 'high').length
    const active = filteredProjects.filter((item) => item.status === 'active').length
    const totalBudget = filteredProjects.reduce((sum, item) => sum + (item.total_budget_paise || 0), 0)
    const totalReleased = filteredProjects.reduce((sum, item) => sum + (item.funds_released_paise || 0), 0)
    return { total, highRisk, active, totalBudget, totalReleased }
  }, [filteredProjects])

  const sortedProjects = useMemo(() => {
    const riskPriority = { high: 0, medium: 1, normal: 2 }
    return [...filteredProjects].sort((left, right) => {
      const leftPriority = riskPriority[left.risk_level || 'normal'] ?? 3
      const rightPriority = riskPriority[right.risk_level || 'normal'] ?? 3
      if (leftPriority !== rightPriority) {
        return leftPriority - rightPriority
      }
      return (right.risk_score || 0) - (left.risk_score || 0)
    })
  }, [filteredProjects])

  const statusPillClass = (value) =>
    value === statusFilter
      ? 'rounded-lg border border-brand-indigo bg-brand-indigo/25 px-4 py-2 text-sm font-semibold text-brand-text'
      : 'rounded-lg border border-brand-border bg-slate-900/50 px-4 py-2 text-sm font-semibold text-brand-muted hover:bg-slate-800/70'

  const stats = [
    {
      label: 'Total Projects',
      value: metrics.total,
      icon: FolderKanban,
      iconClass: 'text-brand-indigo',
    },
    {
      label: 'Total Budget',
      value: formatCurrencyFromPaise(metrics.totalBudget),
      icon: Activity,
      iconClass: 'text-emerald-300',
    },
    {
      label: 'Funds Released',
      value: formatCurrencyFromPaise(metrics.totalReleased),
      icon: CheckCircle2,
      iconClass: 'text-amber-300',
    },
    {
      label: 'Flagged Projects',
      value: metrics.highRisk,
      icon: ShieldCheck,
      iconClass: 'text-red-300',
    },
  ]

  return (
    <div className="space-y-7 min-w-[320px]">
      {!userRole ? (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-brand-muted">Citizen view is public. Government and contractors can sign in for management actions.</p>
          <Link className="btn-primary" to="/login">Login</Link>
        </div>
      ) : null}

      <section className="space-y-5">
        <div className="px-1">
          <h1 className="text-3xl font-bold sm:text-4xl">Public Ledger</h1>
          <p className="mt-1 text-base text-brand-muted">Transparent tracking of all government infrastructure funds.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((item) => {
            const Icon = item.icon
            return (
              <article key={item.label} className="card p-5">
                <div className="mb-4 inline-flex rounded-xl bg-slate-800/80 p-3">
                  <Icon className={`h-5 w-5 ${item.iconClass}`} />
                </div>
                <p className="text-sm text-brand-muted">{item.label}</p>
                <p className="mt-1 text-3xl font-bold tracking-tight">{item.value}</p>
              </article>
            )
          })}
        </div>

        <div className="card p-3 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-brand-muted" />
              <input
                className="input h-10 rounded-xl pl-9"
                placeholder="Search projects or locations..."
                value={locationFilter}
                onChange={(event) => setLocationFilter(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={statusPillClass('all')} onClick={() => setStatusFilter('all')}>All</button>
              <button type="button" className={statusPillClass('active')} onClick={() => setStatusFilter('active')}>Active</button>
              <button type="button" className={statusPillClass('completed')} onClick={() => setStatusFilter('completed')}>Completed</button>
              <button type="button" className={statusPillClass('flagged')} onClick={() => setStatusFilter('flagged')}>Flagged</button>
            </div>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="space-y-1">
              <span className="label text-xs">Budget Min (₹)</span>
              <input
                type="range"
                min={0}
                max={Math.max(budgetCeiling, 1)}
                value={Math.min(budgetMin, budgetMax)}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  setBudgetMin(Math.min(next, budgetMax))
                }}
              />
              <p className="text-xs text-brand-muted">₹{Math.round(budgetMin / 100).toLocaleString()}</p>
            </label>

            <label className="space-y-1">
              <span className="label text-xs">Budget Max (₹)</span>
              <input
                type="range"
                min={0}
                max={Math.max(budgetCeiling, 1)}
                value={Math.max(budgetMin, budgetMax)}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  setBudgetMax(Math.max(next, budgetMin))
                }}
              />
              <p className="text-xs text-brand-muted">₹{Math.round(budgetMax / 100).toLocaleString()}</p>
            </label>
          </div>

          <p className="mt-3 text-xs text-brand-muted">Showing {mergedProjects.length} projects ({projects.length} real + {DEMO_PROJECTS.length} demo)</p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          {sortedProjects.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {sortedProjects.map((project) => (
                <ProjectCard key={project.project_id} project={project} />
              ))}
            </div>
          ) : (
            <EmptyState title="No matching projects" description="Try clearing search and filters." />
          )}

          <div ref={loadMoreRef} className="mt-4 min-h-8 text-center text-xs text-brand-muted">
            {loadingMore ? 'Loading more projects...' : hasNext ? 'Scroll to load more' : 'All projects loaded'}
          </div>
        </div>
        <BudgetPieChart released={metrics.totalReleased} remaining={Math.max(0, metrics.totalBudget - metrics.totalReleased)} />
      </section>
    </div>
  )
}
