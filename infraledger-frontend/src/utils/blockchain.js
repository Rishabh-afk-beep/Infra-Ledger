export function txExplorerUrl(txHash) {
  if (!txHash) return null
  const base = import.meta.env.VITE_POLYGON_EXPLORER_TX_BASE_URL || 'https://amoy.polygonscan.com/tx/'
  return `${base}${txHash}`
}
