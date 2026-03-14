import { AlertTriangle, Brain, CalendarRange, HardHat, MapPin } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { useParams } from 'react-router-dom'
import RiskExplanationCard from '../components/ai/RiskExplanationCard'
import RiskTrendChart from '../components/ai/RiskTrendChart'
import ShapImportanceChart from '../components/ai/ShapImportanceChart'
import BudgetPieChart from '../components/charts/BudgetPieChart'
import ProjectProgressBar from '../components/charts/ProjectProgressBar'
import SpendingTimelineChart from '../components/charts/SpendingTimelineChart'
import ReleaseFundsModal from '../components/funds/ReleaseFundsModal'
import TransactionTable from '../components/funds/TransactionTable'
import ProofList from '../components/proofs/ProofList'
import ProofUploadForm from '../components/proofs/ProofUploadForm'
import EmptyState from '../components/ui/EmptyState'
import RiskBadge from '../components/ui/RiskBadge'
import useAuth from '../hooks/useAuth'
import { ROLES } from '../constants/roles'
import { analyzeProject, getProjectRiskTrend, reviewAnalysis } from '../services/analyticsService'
import { releaseFunds } from '../services/fundService'
import { getProofs, uploadProof } from '../services/proofService'
import { getProject, getProjectTransactions, updateProject } from '../services/projectService'
import { formatCurrencyFromPaise } from '../utils/formatCurrency'
import { formatDate } from '../utils/formatDate'
import { txExplorerUrl } from '../utils/blockchain'

function toDateInputValue(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDateTime(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleString()
}

export default function ProjectDetailPage() {
  const { projectId } = useParams()
  const { userRole } = useAuth()
  const [project, setProject] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [proofs, setProofs] = useState([])
  const [riskTrend, setRiskTrend] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyAnalyze, setBusyAnalyze] = useState(false)
  const [busyUpload, setBusyUpload] = useState(false)
  const [reviewNote, setReviewNote] = useState('')
  const [editMode, setEditMode] = useState(false)
  const [savingMetadata, setSavingMetadata] = useState(false)
  const [releaseModalOpen, setReleaseModalOpen] = useState(false)
  const [releasingFunds, setReleasingFunds] = useState(false)
  const [editForm, setEditForm] = useState({
    name: '',
    location: '',
    end_date: '',
    description: '',
  })

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const [projectData, txData, proofData] = await Promise.all([
        getProject(projectId),
        getProjectTransactions(projectId),
        getProofs(projectId),
      ])
      const trendData = await getProjectRiskTrend(projectId).catch(() => [])
      setProject(projectData)
      setEditForm({
        name: projectData?.name || '',
        location: projectData?.location || '',
        end_date: toDateInputValue(projectData?.end_date),
        description: projectData?.description || '',
      })
      setTransactions(txData)
      setProofs(proofData)
      setRiskTrend(trendData)
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Failed to load project')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    load()
  }, [load])

  const remaining = useMemo(() => {
    if (!project) return 0
    return Math.max(0, project.total_budget_paise - project.funds_released_paise)
  }, [project])

  const canEditMetadata = userRole === ROLES.GOVERNMENT && (project?.funds_released_paise || 0) === 0

  const spendingTimeline = useMemo(() => {
    const sorted = [...transactions].sort((left, right) => {
      const leftTime = new Date(left.release_date || left.created_at || 0).getTime()
      const rightTime = new Date(right.release_date || right.created_at || 0).getTime()
      return leftTime - rightTime
    })

    let running = 0
    return sorted.map((item, index) => {
      running += Number(item.amount_paise || 0)
      return {
        label: `T${index + 1}`,
        amount: running,
      }
    })
  }, [transactions])

  const latestAnalysis = useMemo(() => {
    if (project?.latest_analysis) {
      return project.latest_analysis
    }
    if (project?.risk_level || project?.risk_score) {
      return {
        risk_level: project.risk_level,
        risk_score: project.risk_score,
        analyzed_at: project.last_analyzed_at,
        explanation: '',
        triggered_rules: [],
        shap_importance: {},
      }
    }
    return null
  }, [project])

  const runAnalysis = async () => {
    try {
      setBusyAnalyze(true)
      await analyzeProject(projectId)
      toast.success('Risk analysis completed')
      await load()
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Analysis failed')
    } finally {
      setBusyAnalyze(false)
    }
  }

  const submitReview = async () => {
    if (!reviewNote.trim()) {
      toast.error('Review note is required')
      return
    }
    try {
      await reviewAnalysis(projectId, reviewNote)
      toast.success('Analysis review submitted')
      setReviewNote('')
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Review submission failed')
    }
  }

  const submitProof = async ({ description, files, onFileProgress }) => {
    try {
      setBusyUpload(true)
      const result = await uploadProof(projectId, { description, files, onFileProgress })
      if (result.uploaded.length) {
        toast.success(`${result.uploaded.length} proof file(s) uploaded`)
        await load()
      }
      if (result.failed.length && !result.uploaded.length) {
        toast.error('All uploads failed')
      }
      return result
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Proof upload failed')
      return { uploaded: [], failed: files.map((file) => ({ file, message: 'Upload failed' })) }
    } finally {
      setBusyUpload(false)
    }
  }

  const onSaveMetadata = async () => {
    if (!project) return

    const parsedEndDate = new Date(editForm.end_date)
    if (Number.isNaN(parsedEndDate.getTime())) {
      toast.error('Valid end date is required')
      return
    }

    const start = new Date(project.start_date)
    if (parsedEndDate <= start) {
      toast.error('End date must be after start date')
      return
    }

    try {
      setSavingMetadata(true)
      const payload = {
        name: editForm.name.trim(),
        location: editForm.location.trim(),
        end_date: parsedEndDate.toISOString(),
        description: editForm.description.trim() || null,
      }
      const updated = await updateProject(project.project_id, payload)
      setProject(updated)
      setEditMode(false)
      toast.success('Project metadata updated')
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Failed to update project metadata')
    } finally {
      setSavingMetadata(false)
    }
  }

  const onReleaseFunds = async (payload) => {
    if (!project) return
    try {
      setReleasingFunds(true)
      await releaseFunds(project.project_id, payload)
      toast.success('Funds released successfully')
      setReleaseModalOpen(false)
      await load()
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Failed to release funds')
    } finally {
      setReleasingFunds(false)
    }
  }

  if (loading) {
    return <div className="p-4 text-sm text-brand-muted">Loading project...</div>
  }

  if (!project) {
    return <EmptyState title="Project not found" description="This project may have been removed." />
  }

  return (
    <div className="space-y-6">
      <section className="card p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">Project Detail</p>
            <h1 className="mt-1 text-2xl font-bold md:text-3xl">{project.name}</h1>
            <div className="mt-2 flex flex-wrap gap-4 text-sm text-brand-muted">
              <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" />{project.location}</span>
              <span className="inline-flex items-center gap-1"><HardHat className="h-4 w-4" />{project.contractor_id}</span>
              <span className="inline-flex items-center gap-1"><CalendarRange className="h-4 w-4" />{formatDate(project.start_date)} - {formatDate(project.end_date)}</span>
            </div>
          </div>
          <RiskBadge level={project.risk_level || 'normal'} score={project.risk_score} />
        </div>

        <ProjectProgressBar released={project.funds_released_paise} total={project.total_budget_paise} />
        {userRole === ROLES.GOVERNMENT ? (
          <div className="mt-4">
            <button className="btn-primary" onClick={() => setReleaseModalOpen(true)}>Release Funds</button>
          </div>
        ) : null}
        <div className="mt-4 grid gap-3 text-sm md:grid-cols-3">
          <div className="rounded-xl border border-brand-border bg-slate-800/40 p-3">Total: <span className="font-semibold">{formatCurrencyFromPaise(project.total_budget_paise)}</span></div>
          <div className="rounded-xl border border-brand-border bg-slate-800/40 p-3">Released: <span className="font-semibold">{formatCurrencyFromPaise(project.funds_released_paise)}</span></div>
          <div className="rounded-xl border border-brand-border bg-slate-800/40 p-3">Remaining: <span className="font-semibold">{formatCurrencyFromPaise(remaining)}</span></div>
        </div>
        {userRole === ROLES.GOVERNMENT ? (
          <div className="mt-4 rounded-lg border border-brand-border bg-slate-900/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">Project Metadata</h3>
              {canEditMetadata ? (
                <button className="btn-secondary" onClick={() => setEditMode((prev) => !prev)}>
                  {editMode ? 'Cancel' : 'Edit'}
                </button>
              ) : (
                <p className="text-xs text-brand-muted">Editing locked after first fund release</p>
              )}
            </div>

            {editMode ? (
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="label" htmlFor="meta-name">Project Name</label>
                  <input
                    id="meta-name"
                    className="input"
                    maxLength={200}
                    value={editForm.name}
                    onChange={(event) => setEditForm((prev) => ({ ...prev, name: event.target.value }))}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="meta-location">Location</label>
                  <input
                    id="meta-location"
                    className="input"
                    maxLength={300}
                    value={editForm.location}
                    onChange={(event) => setEditForm((prev) => ({ ...prev, location: event.target.value }))}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="meta-end-date">End Date</label>
                  <input
                    id="meta-end-date"
                    type="date"
                    className="input"
                    value={editForm.end_date}
                    onChange={(event) => setEditForm((prev) => ({ ...prev, end_date: event.target.value }))}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="label" htmlFor="meta-description">Description</label>
                  <textarea
                    id="meta-description"
                    className="input min-h-24"
                    value={editForm.description}
                    onChange={(event) => setEditForm((prev) => ({ ...prev, description: event.target.value }))}
                  />
                </div>
                <div className="md:col-span-2">
                  <button className="btn-primary" onClick={onSaveMetadata} disabled={savingMetadata}>
                    {savingMetadata ? 'Saving...' : 'Save Metadata'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-brand-muted">Name, location, end date, and description can be updated before first fund release.</p>
            )}
          </div>
        ) : null}
        {project.blockchain_tx_hash ? (
          <p className="mt-3 text-sm text-brand-muted">
            Project Tx:{' '}
            <a
              className="text-brand-indigo hover:underline"
              href={txExplorerUrl(project.blockchain_tx_hash)}
              target="_blank"
              rel="noreferrer"
            >
              {project.blockchain_tx_hash}
            </a>
          </p>
        ) : null}
      </section>

      <section className="grid gap-6 xl:grid-cols-3">
        <BudgetPieChart released={project.funds_released_paise} remaining={remaining} />
        <div className="space-y-4 xl:col-span-2">
          {userRole === ROLES.GOVERNMENT ? (
            <div className="card p-5">
              <h2 className="mb-3 inline-flex items-center gap-2 text-lg font-semibold"><Brain className="h-4 w-4" />Risk Analysis</h2>
              <p className="mb-3 text-sm text-brand-muted">Last analyzed: {formatDateTime(latestAnalysis?.analyzed_at || project.last_analyzed_at)}</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary" onClick={runAnalysis} disabled={busyAnalyze}>{busyAnalyze ? 'Analyzing...' : 'Analyze now'}</button>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <RiskExplanationCard analysis={latestAnalysis} />
                <RiskTrendChart data={riskTrend} />
              </div>
              <div className="mt-4">
                <ShapImportanceChart shapImportance={latestAnalysis?.shap_importance || {}} />
              </div>
              <div className="mt-4">
                <label className="label" htmlFor="review-note">Review Note</label>
                <textarea id="review-note" className="input min-h-24" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} />
                <button className="btn-secondary mt-2" onClick={submitReview}>Submit Review</button>
              </div>
            </div>
          ) : null}

          {userRole === ROLES.CONTRACTOR ? <ProofUploadForm onSubmit={submitProof} loading={busyUpload} /> : null}
          {userRole !== ROLES.GOVERNMENT && userRole !== ROLES.CONTRACTOR ? (
            <div className="card flex items-center gap-2 p-4 text-sm text-brand-muted">
              <AlertTriangle className="h-4 w-4" />
              Sign in with proper role to upload proofs or run analysis.
            </div>
          ) : null}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">Fund Transactions</h2>
        {transactions.length ? (
          <div className="space-y-4">
            <SpendingTimelineChart data={spendingTimeline} />
            <TransactionTable transactions={transactions} />
          </div>
        ) : (
          <EmptyState title="No transactions" description="Fund releases will appear here." />
        )}
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">Work Proofs</h2>
        {proofs.length ? <ProofList proofs={proofs} /> : <EmptyState title="No proofs yet" description="Contractors can upload progress evidence here." />}
      </section>

      <ReleaseFundsModal
        open={releaseModalOpen}
        onClose={() => setReleaseModalOpen(false)}
        project={project}
        onSubmit={onReleaseFunds}
        loading={releasingFunds}
      />
    </div>
  )
}
