import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { formatCurrencyFromPaise } from '../../utils/formatCurrency'
import Modal from '../ui/Modal'

function toDateTimeLocalValue(date) {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  const hours = `${date.getHours()}`.padStart(2, '0')
  const minutes = `${date.getMinutes()}`.padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export default function ReleaseFundsModal({ open, onClose, project, onSubmit, loading = false }) {
  const [amountRupees, setAmountRupees] = useState('')
  const [purpose, setPurpose] = useState('')
  const [releaseDate, setReleaseDate] = useState(toDateTimeLocalValue(new Date()))

  useEffect(() => {
    if (!open) return
    setAmountRupees('')
    setPurpose('')
    setReleaseDate(toDateTimeLocalValue(new Date()))
  }, [open, project?.project_id])

  const remainingPaise = useMemo(() => {
    if (!project) return 0
    return Math.max(0, project.total_budget_paise - project.funds_released_paise)
  }, [project])

  const amountFormatValid = amountRupees === '' || /^\d+(\.\d{0,2})?$/.test(amountRupees)
  const amountPaise = useMemo(() => {
    if (!amountFormatValid || !amountRupees) return 0
    return Math.round(Number(amountRupees) * 100)
  }, [amountRupees, amountFormatValid])

  const amountError = useMemo(() => {
    if (!amountRupees) return 'Amount is required'
    if (!amountFormatValid) return 'Use at most 2 decimal places'
    if (amountPaise <= 0) return 'Amount must be greater than zero'
    if (amountPaise > remainingPaise) return 'Amount cannot exceed remaining budget'
    return ''
  }, [amountRupees, amountFormatValid, amountPaise, remainingPaise])

  const purposeError = useMemo(() => {
    const trimmed = purpose.trim()
    if (!trimmed) return 'Purpose is required'
    if (trimmed.length > 500) return 'Purpose cannot exceed 500 characters'
    if (trimmed.length < 3) return 'Purpose must be at least 3 characters'
    return ''
  }, [purpose])

  const dateError = useMemo(() => {
    const parsed = new Date(releaseDate)
    if (Number.isNaN(parsed.getTime())) return 'Valid date is required'
    return ''
  }, [releaseDate])

  const canSubmit = Boolean(project) && !loading && !amountError && !purposeError && !dateError

  const submit = async () => {
    if (!canSubmit) {
      toast.error(amountError || purposeError || dateError || 'Invalid form values')
      return
    }
    await onSubmit({ amount_paise: amountPaise, purpose: purpose.trim(), release_date: new Date(releaseDate).toISOString() })
    setAmountRupees('')
    setPurpose('')
    setReleaseDate(toDateTimeLocalValue(new Date()))
  }

  return (
    <Modal
      title={project ? `Release Funds: ${project.name}` : 'Release Funds'}
      open={open}
      onClose={onClose}
      footer={
        <button className="btn-primary" onClick={submit} disabled={loading || !project}>
          {loading ? 'Releasing...' : 'Confirm Release'}
        </button>
      }
    >
      <p className="mb-4 text-sm text-brand-muted">Remaining: {formatCurrencyFromPaise(remainingPaise)}</p>
      <label className="label" htmlFor="amount">Amount (₹)</label>
      <input
        id="amount"
        className="input mb-4"
        type="number"
        min="0"
        step="0.01"
        value={amountRupees}
        onChange={(event) => setAmountRupees(event.target.value)}
      />
      {amountError ? <p className="mb-3 text-xs text-red-300">{amountError}</p> : null}

      <label className="label" htmlFor="purpose">Purpose</label>
      <textarea
        id="purpose"
        className="input min-h-24"
        maxLength={500}
        value={purpose}
        onChange={(event) => setPurpose(event.target.value)}
      />
      <div className="mt-1 flex items-center justify-between text-xs">
        {purposeError ? <span className="text-red-300">{purposeError}</span> : <span className="text-brand-muted">Provide clear release reason.</span>}
        <span className="text-brand-muted">{purpose.length}/500</span>
      </div>

      <label className="label mt-4" htmlFor="release-date">Date</label>
      <input
        id="release-date"
        className="input"
        type="datetime-local"
        value={releaseDate}
        onChange={(event) => setReleaseDate(event.target.value)}
      />
      {dateError ? <p className="mt-1 text-xs text-red-300">{dateError}</p> : null}
    </Modal>
  )
}
