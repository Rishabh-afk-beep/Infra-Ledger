export default function Modal({ title, open, onClose, children, footer }) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="card w-full max-w-2xl rounded-2xl p-6">
        <div className="mb-5 flex items-center justify-between gap-3 border-b border-brand-border pb-4">
          <h3 className="text-xl font-bold tracking-tight">{title}</h3>
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
        <div>{children}</div>
        {footer ? <div className="mt-6 border-t border-brand-border pt-4">{footer}</div> : null}
      </div>
    </div>
  )
}
