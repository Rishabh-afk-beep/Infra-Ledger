export function formatCurrencyFromPaise(paise = 0) {
  const value = Number(paise || 0) / 100
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)
}

export function formatCurrencyShortFromPaise(paise = 0) {
  const rupees = Number(paise || 0) / 100
  if (rupees >= 10000000) {
    return `₹${(rupees / 10000000).toFixed(1).replace('.0', '')} Cr`
  }
  if (rupees >= 100000) {
    return `₹${(rupees / 100000).toFixed(1).replace('.0', '')} L`
  }
  return formatCurrencyFromPaise(paise)
}
