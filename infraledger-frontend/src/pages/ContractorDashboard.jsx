import { UploadCloud } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import EmptyState from '../components/ui/EmptyState'
import useAuth from '../hooks/useAuth'
import useProjects from '../hooks/useProjects'
import { getProofs, uploadProof } from '../services/proofService'
import { txExplorerUrl } from '../utils/blockchain'

const ACCEPTED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

function tabButtonClass(active) {
  return active
    ? 'rounded-xl border border-brand-indigo/50 bg-brand-indigo/15 px-4 py-2.5 text-sm font-semibold text-brand-text'
    : 'rounded-xl border border-transparent px-4 py-2.5 text-sm font-semibold text-brand-muted hover:border-brand-border hover:bg-slate-800/60 hover:text-brand-text'
}

function statusClass(status) {
  const value = (status || '').toLowerCase()
  if (value === 'completed') return 'bg-emerald-500/20 text-emerald-300'
  if (value === 'flagged') return 'bg-amber-500/20 text-amber-300'
  return 'bg-slate-600/40 text-slate-200'
}

function formatRelativeTime(value) {
  if (!value) return 'No proof submitted yet'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'No proof submitted yet'
  const diffMs = Date.now() - date.getTime()
  const days = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
  if (days === 0) return 'Last proof: today'
  if (days === 1) return 'Last proof: 1 day ago'
  return `Last proof: ${days} days ago`
}

function proofStatusChip(proof) {
  const status = (proof?.blockchain_status || '').toLowerCase()
  if (status === 'confirmed' || proof?.blockchain_tx_hash) {
    return 'bg-emerald-500/20 text-emerald-300'
  }
  return 'bg-amber-500/20 text-amber-300'
}

function proofStatusLabel(proof) {
  const status = (proof?.blockchain_status || '').toLowerCase()
  if (status === 'confirmed' || proof?.blockchain_tx_hash) {
    return 'On-chain'
  }
  return 'Pending chain sync'
}

export default function ContractorDashboardPage() {
  const { currentUser } = useAuth()
  const { projects, loading, refetch } = useProjects()
  const [activeTab, setActiveTab] = useState('projects')
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState([])
  const [proofHistory, setProofHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [uploadProgress, setUploadProgress] = useState({})
  const [failedUploads, setFailedUploads] = useState([])
  const fileInputRef = useRef(null)

  const validateFiles = (items) => {
    const next = Array.from(items || [])
    if (!next.length) return []
    for (const file of next) {
      if (!ACCEPTED_TYPES.has(file.type)) {
        toast.error('Only JPG, PNG, PDF, DOCX are allowed')
        return null
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        toast.error(`${file.name} exceeds 10MB limit`)
        return null
      }
    }
    return next
  }

  const selectFiles = (items) => {
    const next = validateFiles(items)
    if (!next) return
    setFiles(next)
    setUploadProgress({})
    setFailedUploads([])
  }

  const myProjects = useMemo(() => {
    if (!currentUser?.uid) return []
    return projects.filter((item) => item.contractor_id === currentUser.uid)
  }, [projects, currentUser?.uid])

  useEffect(() => {
    if (!selectedProjectId && myProjects.length) {
      setSelectedProjectId(myProjects[0].project_id)
    }
  }, [myProjects, selectedProjectId])

  useEffect(() => {
    const loadProofHistory = async () => {
      if (!myProjects.length) {
        setProofHistory([])
        return
      }

      try {
        setLoadingHistory(true)
        const results = await Promise.all(
          myProjects.map(async (project) => {
            const proofs = await getProofs(project.project_id)
            return proofs.map((proof) => ({
              ...proof,
              project_name: project.name,
              project_id: project.project_id,
            }))
          }),
        )
        const merged = results
          .flat()
          .sort((left, right) => new Date(right.created_at || 0).getTime() - new Date(left.created_at || 0).getTime())
        setProofHistory(merged)
      } catch {
        setProofHistory([])
      } finally {
        setLoadingHistory(false)
      }
    }

    loadProofHistory()
  }, [myProjects])

  const latestProofByProject = useMemo(() => {
    const lookup = {}
    for (const proof of proofHistory) {
      if (!lookup[proof.project_id]) {
        lookup[proof.project_id] = proof.created_at
      }
    }
    return lookup
  }, [proofHistory])

  const handleUpload = async (event) => {
    event.preventDefault()
    if (!selectedProjectId) {
      toast.error('Select a project first')
      return
    }
    if (!description.trim()) {
      toast.error('Work description is required')
      return
    }
    if (description.trim().length > 500) {
      toast.error('Description must be 500 characters or less')
      return
    }
    if (!files.length) {
      toast.error('Select at least one file')
      return
    }

    try {
      setSubmitting(true)
      const result = await uploadProof(selectedProjectId, {
        description,
        files,
        onFileProgress: (fileName, percent) => {
          setUploadProgress((prev) => ({ ...prev, [fileName]: percent }))
        },
      })
      if (result.uploaded.length) {
        toast.success(`${result.uploaded.length} file(s) uploaded`)
        setDescription('')
        setFiles([])
        setUploadProgress({})
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
        await refetch()
      }
      const contextName = myProjects.find((project) => project.project_id === selectedProjectId)?.name || selectedProjectId
      setFailedUploads(
        result.failed.map((item) => ({
          ...item,
          project_id: selectedProjectId,
          project_name: contextName,
          description: description.trim(),
        })),
      )
      if (result.failed.length) {
        toast.error(`${result.failed.length} file(s) failed. Re-submit to retry.`)
      }
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Upload failed')
    } finally {
      setSubmitting(false)
    }
  }

  const retryFailedFromHistory = async (entry) => {
    try {
      setSubmitting(true)
      const result = await uploadProof(entry.project_id, {
        description: entry.description,
        files: [entry.file],
        onFileProgress: (fileName, percent) => {
          setUploadProgress((prev) => ({ ...prev, [fileName]: percent }))
        },
      })
      if (result.uploaded.length) {
        toast.success(`${entry.file.name} uploaded successfully`)
        setFailedUploads((prev) => prev.filter((item) => item.file.name !== entry.file.name || item.project_id !== entry.project_id))
        await refetch()
      }
      if (result.failed.length) {
        toast.error(`Retry failed for ${entry.file.name}`)
      }
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Retry failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8">
      <section className="card p-6 md:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">Delivery Console</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Contractor Portal</h1>
        <p className="mt-2 text-base text-brand-muted md:text-lg">Manage assigned projects, upload progress evidence, and monitor submission history.</p>
      </section>

      <section>
        <div className="flex flex-wrap gap-3 rounded-xl border border-brand-border bg-brand-card/60 p-2">
          <button className={tabButtonClass(activeTab === 'projects')} onClick={() => setActiveTab('projects')}>My Projects</button>
          <button className={tabButtonClass(activeTab === 'upload')} onClick={() => setActiveTab('upload')}>Upload Proofs</button>
          <button className={tabButtonClass(activeTab === 'history')} onClick={() => setActiveTab('history')}>Submission History</button>
        </div>
      </section>

      {activeTab === 'projects' ? (
        <section className="grid gap-6 md:grid-cols-2">
          {myProjects.length ? (
            myProjects.map((project) => {
              const completion = Math.max(0, Math.min(100, Number(project.completion_percentage || 0)))
              return (
                <article key={project.project_id} className="card min-h-[240px] p-6">
                  <div className="mb-5 flex items-start justify-between gap-3">
                    <h3 className="text-2xl font-semibold leading-tight">{project.name}</h3>
                    <span className={`rounded-lg px-3 py-1 text-xs font-semibold uppercase ${statusClass(project.status)}`}>
                      {project.status || 'active'}
                    </span>
                  </div>

                  <p className="mb-2 text-sm text-brand-muted">Completion</p>
                  <div className="mb-3 h-3 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-brand-indigo" style={{ width: `${completion}%` }} />
                  </div>
                  <p className="mb-6 text-right text-sm font-semibold">{completion}%</p>

                  <div className="border-t border-brand-border pt-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-brand-muted">{formatRelativeTime(latestProofByProject[project.project_id])}</p>
                      <button
                        className="btn-primary px-5 py-2.5"
                        onClick={() => {
                          setSelectedProjectId(project.project_id)
                          setActiveTab('upload')
                        }}
                      >
                        Submit Work
                      </button>
                    </div>
                  </div>
                </article>
              )
            })
          ) : (
            <EmptyState title="No assigned projects" description="You will see assigned work here." />
          )}
        </section>
      ) : null}

      {activeTab === 'upload' ? (
        <section className="card max-w-5xl p-6 md:p-8">
          <form onSubmit={handleUpload} className="space-y-6">
            <div>
              <label className="label" htmlFor="project-select">Select Project</label>
              <select
                id="project-select"
                className="input h-12 rounded-xl"
                value={selectedProjectId}
                onChange={(event) => setSelectedProjectId(event.target.value)}
              >
                <option value="">Choose project</option>
                {myProjects.map((project) => (
                  <option key={project.project_id} value={project.project_id}>{project.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Upload Evidence</label>
              <button
                type="button"
                className={`relative w-full rounded-2xl border border-dashed p-10 text-center ${dragOver ? 'border-brand-indigo bg-slate-800' : 'border-brand-border bg-slate-800/50 hover:bg-slate-800'}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault()
                  setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragOver(false)
                  selectFiles(event.dataTransfer?.files)
                }}
              >
                <input
                  ref={fileInputRef}
                  className="hidden"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(event) => selectFiles(event.target.files)}
                />
                <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-slate-700/50">
                  <UploadCloud className="h-8 w-8 text-brand-muted" />
                </div>
                <p className="text-lg font-semibold">Drag & drop files here, or click to browse</p>
                <p className="mt-2 text-sm text-brand-muted">Supports JPG, PNG, PDF, DOCX (Max 10MB each)</p>
                {files.length ? <p className="mt-3 text-sm text-brand-indigo">{files.length} file(s) selected</p> : <p className="mt-3 text-sm text-brand-muted">No files selected</p>}
              </button>
              {files.length ? (
                <div className="mt-3 space-y-2 rounded-xl border border-brand-border bg-slate-900/40 p-3">
                  {files.map((file) => {
                    const progress = uploadProgress[file.name] ?? 0
                    return (
                      <div key={file.name}>
                        <div className="mb-1 flex justify-between text-xs text-brand-muted">
                          <span className="truncate pr-3">{file.name}</span>
                          <span>{progress}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                          <div className="h-full rounded-full bg-brand-indigo transition-all" style={{ width: `${progress}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : null}
              {failedUploads.length ? (
                <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {failedUploads.length} file(s) failed in last attempt. Click submit again to retry failed files.
                </div>
              ) : null}
            </div>

            <div>
              <label className="label" htmlFor="proof-description">Work Description</label>
              <textarea
                id="proof-description"
                className="input min-h-32 rounded-xl"
                placeholder="Describe the work completed in these photos/documents..."
                value={description}
                maxLength={500}
                onChange={(event) => setDescription(event.target.value)}
              />
              <p className="mt-1 text-right text-xs text-brand-muted">{description.length}/500</p>
            </div>

            <button className="btn-primary h-12 w-full" type="submit" disabled={submitting || loading}>
              {submitting ? 'Submitting...' : 'Submit Proofs to Ledger'}
            </button>
          </form>
        </section>
      ) : null}

      {activeTab === 'history' ? (
        <section className="card overflow-hidden">
          <div className="border-b border-brand-border p-4">
            <h2 className="text-xl font-semibold">Submission History</h2>
          </div>
          {failedUploads.length ? (
            <div className="border-b border-brand-border bg-amber-500/5 p-4">
              <h3 className="mb-3 text-sm font-semibold text-amber-300">Failed Uploads</h3>
              <div className="space-y-2">
                {failedUploads.map((item) => (
                  <div key={`${item.project_id}-${item.file.name}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                    <div>
                      <p className="text-sm text-brand-text">{item.file.name}</p>
                      <p className="text-xs text-brand-muted">{item.project_name} • {item.message}</p>
                    </div>
                    <button className="btn-secondary" onClick={() => retryFailedFromHistory(item)} disabled={submitting}>
                      {submitting ? 'Retrying...' : 'Retry'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {loadingHistory ? (
            <div className="p-4 text-sm text-brand-muted">Loading submissions...</div>
          ) : proofHistory.length ? (
            <div className="overflow-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="border-b border-brand-border bg-slate-900/40 text-[11px] uppercase tracking-wide text-brand-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Project</th>
                    <th className="px-4 py-3 font-semibold">Description</th>
                    <th className="px-4 py-3 font-semibold">File</th>
                    <th className="px-4 py-3 font-semibold">IPFS</th>
                    <th className="px-4 py-3 font-semibold">Transaction</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {proofHistory.map((proof) => (
                    <tr key={proof.proof_id || `${proof.project_id}-${proof.created_at}`} className="border-b border-slate-800/80 hover:bg-slate-900/40">
                      <td className="px-4 py-3 align-top">{proof.project_name}</td>
                      <td className="max-w-md px-4 py-3 align-top">{proof.description || '-'}</td>
                      <td className="px-4 py-3 align-top">{proof.file_name || '-'}</td>
                      <td className="px-4 py-3 align-top text-xs">
                        {proof.ipfs_url ? (
                          <a href={proof.ipfs_url} target="_blank" rel="noreferrer" className="text-brand-indigo hover:underline">
                            {proof.ipfs_hash || 'Open'}
                          </a>
                        ) : (
                          <span className="text-brand-muted">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-xs">
                        {proof.blockchain_tx_hash ? (
                          <a href={txExplorerUrl(proof.blockchain_tx_hash)} target="_blank" rel="noreferrer" className="text-brand-indigo hover:underline">
                            {proof.blockchain_tx_hash.slice(0, 10)}...{proof.blockchain_tx_hash.slice(-8)}
                          </a>
                        ) : (
                          <span className="text-brand-muted">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span className={`rounded-md px-2 py-1 text-xs font-semibold ${proofStatusChip(proof)}`}>
                          {proofStatusLabel(proof)}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top">{new Date(proof.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4 text-sm text-brand-muted">No submissions yet.</div>
          )}
        </section>
      ) : null}
    </div>
  )
}
