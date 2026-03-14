import { RotateCcw, UploadCloud, X } from 'lucide-react'
import { useRef, useState } from 'react'
import toast from 'react-hot-toast'

const ACCEPTED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

export default function ProofUploadForm({ onSubmit, loading = false }) {
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState([])
  const [dragOver, setDragOver] = useState(false)
  const [progressByFile, setProgressByFile] = useState({})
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

  const onFilesSelected = (items) => {
    const next = validateFiles(items)
    if (!next) return
    setFiles(next)
    setProgressByFile({})
    setFailedUploads([])
  }

  const removeFile = (name) => {
    setFiles((prev) => prev.filter((item) => item.name !== name))
    setProgressByFile((prev) => {
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  const submit = async (event) => {
    event.preventDefault()
    const safeDescription = description.trim()
    if (!safeDescription) {
      toast.error('Description is required')
      return
    }
    if (safeDescription.length > 500) {
      toast.error('Description must be 500 characters or less')
      return
    }
    if (!files.length) {
      toast.error('Select at least one file')
      return
    }
    const result = await onSubmit({
      description: safeDescription,
      files,
      onFileProgress: (fileName, percent) => {
        setProgressByFile((prev) => ({ ...prev, [fileName]: percent }))
      },
    })

    if (result?.failed?.length) {
      setFailedUploads(result.failed)
      toast.error(`${result.failed.length} file(s) failed. You can retry.`)
    } else {
      setDescription('')
      setFiles([])
      setProgressByFile({})
      setFailedUploads([])
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const retryFailed = async () => {
    if (!failedUploads.length) return
    const retryFiles = failedUploads.map((item) => item.file)
    const result = await onSubmit({
      description: description.trim(),
      files: retryFiles,
      onFileProgress: (fileName, percent) => {
        setProgressByFile((prev) => ({ ...prev, [fileName]: percent }))
      },
    })
    setFailedUploads(result?.failed ?? [])
  }

  const totalSize = files.reduce((sum, file) => sum + file.size, 0)

  return (
    <form className="card rounded-2xl p-5" onSubmit={submit}>
      <h3 className="mb-3 text-lg font-semibold">Upload Work Proof</h3>
      <label className="label" htmlFor="proof-description">Description</label>
      <textarea
        id="proof-description"
        className="input mb-1 min-h-24 rounded-xl"
        maxLength={500}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <p className="mb-4 text-right text-xs text-brand-muted">{description.length}/500</p>

      <label className="label">Files</label>
      <button
        type="button"
        className={`mb-4 w-full rounded-2xl border border-dashed p-8 text-center ${dragOver ? 'border-brand-indigo bg-slate-800' : 'border-brand-border bg-slate-800/50 hover:bg-slate-800/80'}`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragOver(false)
          onFilesSelected(event.dataTransfer?.files)
        }}
      >
        <div className="mx-auto mb-2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-700/50">
          <UploadCloud className="h-5 w-5 text-brand-muted" />
        </div>
        <p className="font-semibold">Drag & drop files here, or click to browse</p>
        <p className="mt-1 text-xs text-brand-muted">JPG, PNG, PDF, DOCX · Max 10MB each</p>
        <p className="mt-2 text-xs text-brand-indigo">{files.length ? `${files.length} file(s) selected` : 'No files selected'}</p>
      </button>

      {files.length ? (
        <div className="mb-4 rounded-xl border border-brand-border bg-slate-900/50 p-3">
          <div className="mb-2 flex items-center justify-between text-xs text-brand-muted">
            <span>Selected Files</span>
            <span>{(totalSize / (1024 * 1024)).toFixed(2)} MB total</span>
          </div>
          <div className="space-y-2">
            {files.map((file) => {
              const progress = progressByFile[file.name] ?? 0
              return (
                <div key={file.name} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <p className="truncate text-xs text-brand-text">{file.name}</p>
                    <button
                      type="button"
                      className="rounded p-1 text-brand-muted hover:bg-slate-800 hover:text-brand-text"
                      onClick={() => removeFile(file.name)}
                      disabled={loading}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-brand-indigo transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="mt-1 text-right text-[11px] text-brand-muted">{progress}%</p>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}

      {failedUploads.length ? (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
          <div className="mb-2 text-xs font-semibold text-amber-300">Failed Uploads</div>
          <ul className="mb-2 space-y-1 text-xs text-amber-100">
            {failedUploads.map((item) => (
              <li key={item.file.name}>{item.file.name}: {item.message}</li>
            ))}
          </ul>
          <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={retryFailed}>
            <RotateCcw className="h-4 w-4" />Retry Failed
          </button>
        </div>
      ) : null}

      <input
        ref={fileInputRef}
        id="proof-files"
        className="hidden"
        type="file"
        multiple
        accept="image/jpeg,image/png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(event) => onFilesSelected(event.target.files)}
      />

      <button className="btn-primary h-11 w-full rounded-xl" type="submit" disabled={loading}>
        {loading ? 'Uploading...' : 'Upload Proof to Ledger'}
      </button>
    </form>
  )
}
