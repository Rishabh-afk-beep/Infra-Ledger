import { formatCurrencyFromPaise } from '../../utils/formatCurrency'
import { formatDate } from '../../utils/formatDate'
import { txExplorerUrl } from '../../utils/blockchain'

export default function TransactionTable({ transactions = [] }) {
  return (
    <div className="card overflow-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="border-b border-brand-border bg-slate-900/40 text-[11px] uppercase tracking-wide text-brand-muted">
          <tr>
            <th className="px-4 py-3 font-semibold">Release Date</th>
            <th className="px-4 py-3 font-semibold">Amount</th>
            <th className="px-4 py-3 font-semibold">Purpose</th>
            <th className="px-4 py-3 font-semibold">Status</th>
            <th className="px-4 py-3 font-semibold">Tx Hash</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((item, index) => (
            <tr key={`${item.blockchain_tx_hash}-${index}`} className="border-b border-slate-800/80 hover:bg-slate-900/40">
              <td className="px-4 py-3">{formatDate(item.release_date || item.created_at)}</td>
              <td className="px-4 py-3 font-semibold">{formatCurrencyFromPaise(item.amount_paise)}</td>
              <td className="px-4 py-3">{item.purpose}</td>
              <td className="px-4 py-3">
                <span className="rounded-md bg-slate-700/40 px-2 py-1 text-xs font-semibold uppercase text-brand-muted">
                  {item.status}
                </span>
              </td>
              <td className="px-4 py-3 text-xs">
                {item.blockchain_tx_hash ? (
                  <a
                    href={txExplorerUrl(item.blockchain_tx_hash)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand-indigo hover:underline"
                  >
                    {item.blockchain_tx_hash}
                  </a>
                ) : (
                  <span className="text-brand-muted">-</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
