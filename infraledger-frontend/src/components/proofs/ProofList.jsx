import { formatDate } from '../../utils/formatDate'
import { useState } from 'react'
import { txExplorerUrl } from '../../utils/blockchain'

function proofStatusChip(item) {
  const status = (item?.blockchain_status || '').toLowerCase()
  if (status === 'confirmed' || item?.blockchain_tx_hash) {
    return 'bg-emerald-500/20 text-emerald-300'
  }
  return 'bg-amber-500/20 text-amber-300'
}

function proofStatusLabel(item) {
  const status = (item?.blockchain_status || '').toLowerCase()
  if (status === 'confirmed' || item?.blockchain_tx_hash) {
    return 'On-chain'
  }
  return 'Pending chain sync'
}

export default function ProofList({ proofs = [] }) {
  const [activeImage, setActiveImage] = useState(null)
  const imageProofs = proofs.filter((item) => item.file_type === 'image/jpeg' || item.file_type === 'image/png')

  return (
    <div className="space-y-4">
      {imageProofs.length ? (
        <div className="card p-5">
          <h3 className="mb-3 text-lg font-semibold">Proof Gallery</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {imageProofs.map((item, index) => (
              <button
                type="button"
                key={`${item.ipfs_hash}-thumb-${index}`}
                onClick={() => setActiveImage(item)}
                className="overflow-hidden rounded-xl border border-brand-border bg-slate-900/40 transition hover:border-brand-indigo/40 hover:bg-slate-900/70"
              >
                <img src={item.ipfs_url} alt={item.file_name} className="h-32 w-full object-cover" loading="lazy" />
                <div className="p-2 text-xs text-brand-muted">{item.file_name}</div>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="card overflow-auto">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b border-brand-border bg-slate-900/40 text-[11px] uppercase tracking-wide text-brand-muted">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">File</th>
              <th className="px-4 py-3 font-semibold">Description</th>
              <th className="px-4 py-3 font-semibold">IPFS</th>
              <th className="px-4 py-3 font-semibold">Transaction</th>
              <th className="px-4 py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {proofs.map((item, index) => (
              <tr key={`${item.ipfs_hash}-${index}`} className="border-b border-slate-800/80 hover:bg-slate-900/40">
                <td className="px-4 py-3 align-top">{formatDate(item.created_at)}</td>
                <td className="px-4 py-3 align-top">{item.file_name}</td>
                <td className="max-w-md px-4 py-3 align-top">{item.description}</td>
                <td className="px-4 py-3 align-top text-xs">
                  <a href={item.ipfs_url} className="text-brand-indigo hover:underline" target="_blank" rel="noreferrer">
                    {item.ipfs_hash}
                  </a>
                </td>
                <td className="px-4 py-3 align-top text-xs">
                  {item.blockchain_tx_hash ? (
                    <a
                      href={txExplorerUrl(item.blockchain_tx_hash)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand-indigo hover:underline"
                    >
                      {item.blockchain_tx_hash.slice(0, 10)}...{item.blockchain_tx_hash.slice(-8)}
                    </a>
                  ) : (
                    <span className="text-brand-muted">-</span>
                  )}
                </td>
                <td className="px-4 py-3 align-top">
                  <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${proofStatusChip(item)}`}>
                    {proofStatusLabel(item)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {activeImage ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="max-h-[95vh] w-full max-w-4xl overflow-auto rounded-2xl border border-brand-border bg-slate-900 p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-base font-semibold">{activeImage.file_name}</p>
              <button type="button" className="btn-secondary" onClick={() => setActiveImage(null)}>Close</button>
            </div>
            <img src={activeImage.ipfs_url} alt={activeImage.file_name} className="max-h-[70vh] w-full rounded-lg object-contain" />
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <span className="text-brand-muted">IPFS:</span>
              <a href={activeImage.ipfs_url} target="_blank" rel="noreferrer" className="text-brand-indigo hover:underline">
                {activeImage.ipfs_hash}
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
