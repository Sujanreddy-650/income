export const EXPENSE_CATEGORIES = [
  'Food',
  'Shopping',
  'Travel',
  'Medical',
  'Office expenses',
  'Utilities',
  'Education',
  'Other',
]

export const CATEGORY_COLORS = {
  Food: '#f59e0b',
  Shopping: '#ec4899',
  Travel: '#0ea5e9',
  Medical: '#ef4444',
  'Office expenses': '#6366f1',
  Utilities: '#14b8a6',
  Education: '#8b5cf6',
  Other: '#64748b',
}

export function formatCurrency(value, currency = 'INR') {
  const num = Number(value ?? 0)
  if (Number.isNaN(num)) return '₹0.00'
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num)
  } catch {
    return `₹${num.toFixed(2)}`
  }
}

export function formatDate(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function getErrorMessage(err, fallback = 'Something went wrong') {
  if (!err) return fallback
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((d) => d.msg || JSON.stringify(d)).join(', ')
  }
  return err.message || fallback
}
