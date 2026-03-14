import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { createProject, getContractors } from '../services/projectService'

export default function CreateProjectPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    name: '',
    location: '',
    contractor_id: '',
    total_budget_rupees: '',
    start_date: '',
    end_date: '',
    description: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [contractors, setContractors] = useState([])
  const [loadingContractors, setLoadingContractors] = useState(true)

  const onChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  useEffect(() => {
    const loadContractors = async () => {
      try {
        setLoadingContractors(true)
        const items = await getContractors()
        setContractors(items)
      } catch (error) {
        toast.error(error?.response?.data?.error || 'Failed to load contractors')
      } finally {
        setLoadingContractors(false)
      }
    }
    loadContractors()
  }, [])

  const onSubmit = async (event) => {
    event.preventDefault()

    const budgetRupees = Number(form.total_budget_rupees)
    if (!Number.isFinite(budgetRupees) || budgetRupees <= 0) {
      toast.error('Budget must be greater than zero')
      return
    }

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const startDate = new Date(form.start_date)
    const endDate = new Date(form.end_date)

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      toast.error('Start and end dates are required')
      return
    }

    if (endDate < today) {
      toast.error('End date cannot be in the past')
      return
    }

    if (endDate <= startDate) {
      toast.error('End date must be after start date')
      return
    }

    try {
      setSubmitting(true)
      const payload = {
        name: form.name.trim(),
        location: form.location.trim(),
        contractor_id: form.contractor_id,
        total_budget_paise: Math.round(budgetRupees * 100),
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
        description: form.description?.trim() || null,
      }
      const created = await createProject(payload)
      toast.success('Project created successfully')
      navigate(`/project/${created.project_id}`)
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Failed to create project')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8">
      <section className="card p-6 md:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">Project Setup</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Create Infrastructure Project</h1>
        <p className="mt-2 text-base text-brand-muted md:text-lg">Set project metadata, assign contractor, and register it with full audit trail.</p>
      </section>

      <form onSubmit={onSubmit} className="card max-w-5xl p-6 md:p-8">
        <div className="mb-8 border-b border-brand-border pb-5">
          <h2 className="text-2xl font-semibold">Project Details</h2>
          <p className="mt-1 text-base text-brand-muted">All amounts are entered in rupees and saved in paise.</p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">Project Name</label>
            <input
              id="name"
              className="input h-12 rounded-xl"
              maxLength={200}
              placeholder="e.g. Mumbai Metro Line 3 Extension"
              value={form.name}
              onChange={(e) => onChange('name', e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="location">Location</label>
            <input
              id="location"
              className="input h-12 rounded-xl"
              maxLength={300}
              placeholder="City, District, State"
              value={form.location}
              onChange={(e) => onChange('location', e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="contractor">Contractor Assignment</label>
            <select
              id="contractor"
              className="input h-12 rounded-xl"
              value={form.contractor_id}
              onChange={(e) => onChange('contractor_id', e.target.value)}
              disabled={loadingContractors}
              required
            >
              <option value="">{loadingContractors ? 'Loading contractors...' : 'Select contractor'}</option>
              {contractors.map((contractor) => (
                <option key={contractor.value} value={contractor.value}>
                  {contractor.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="budget">Total Budget (₹)</label>
            <input
              id="budget"
              type="number"
              min="1"
              className="input h-12 rounded-xl"
              placeholder="Enter budget in INR"
              value={form.total_budget_rupees}
              onChange={(e) => onChange('total_budget_rupees', e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="start-date">Start Date</label>
            <input
              id="start-date"
              type="date"
              className="input h-12 rounded-xl"
              value={form.start_date}
              onChange={(e) => onChange('start_date', e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="end-date">End Date</label>
            <input
              id="end-date"
              type="date"
              className="input h-12 rounded-xl"
              value={form.end_date}
              onChange={(e) => onChange('end_date', e.target.value)}
              required
            />
          </div>
        </div>

        <div className="mt-7">
          <label className="label" htmlFor="description">Project Description</label>
          <textarea
            id="description"
            className="input min-h-32 rounded-xl"
            placeholder="Describe project scope, milestones, and expected outcomes..."
            value={form.description}
            onChange={(e) => onChange('description', e.target.value)}
          />
        </div>

        <button className="btn-primary mt-8 h-12 w-full rounded-xl" type="submit" disabled={submitting}>
          {submitting ? 'Creating Project...' : 'Create Project on Ledger'}
        </button>
      </form>
    </div>
  )
}
