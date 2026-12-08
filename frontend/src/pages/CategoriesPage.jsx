import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Tags, AlertCircle } from 'lucide-react'
import { analyticsAPI, invoicesAPI } from '../services/api'
import {
  EXPENSE_CATEGORIES,
  CATEGORY_COLORS,
  formatCurrency,
  getErrorMessage,
} from '../utils/formatters'

export default function CategoriesPage() {
  const [searchParams] = useSearchParams()
  const initialCategory = searchParams.get('category')
  const [categories, setCategories] = useState([])
  const [invoices, setInvoices] = useState([])
  const [selectedCat, setSelectedCat] = useState(() =>
    EXPENSE_CATEGORIES.includes(initialCategory) ? initialCategory : ''
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [catRes, invRes] = await Promise.all([
        analyticsAPI.categories(),
        invoicesAPI.list(),
      ])
      setCategories(catRes.data || [])
      setInvoices(invRes.data || [])
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load categories'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleReassign = async (invoiceId, newCategory) => {
    try {
      await invoicesAPI.updateCategory(invoiceId, newCategory)
      await load()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update category'))
    }
  }

  const filteredInvoices = selectedCat
    ? invoices.filter((i) => (i.category || 'Other') === selectedCat)
    : invoices

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Expense Categories
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Automatic AI classification with manual override across 8 standardized expense categories.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Category cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {EXPENSE_CATEGORIES.map((cat) => {
          const stat = categories.find((c) => c.category === cat) || {
            total: 0,
            count: 0,
          }
          const active = selectedCat === cat
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(active ? '' : cat)}
              className={`rounded-xl border p-4 text-left transition ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: CATEGORY_COLORS[cat] || '#64748b' }}
                />
                <span
                  className={`text-xs font-semibold ${
                    active ? 'text-amber-300' : 'text-slate-400'
                  }`}
                >
                  {stat.count} invoice(s)
                </span>
              </div>
              <p className="mt-3 text-sm font-bold">{cat}</p>
              <p
                className={`mt-1 text-lg font-bold tabular-nums ${
                  active ? 'text-white' : 'text-slate-900'
                }`}
              >
                {formatCurrency(stat.total)}
              </p>
            </button>
          )
        })}
      </div>

      {/* Category assignment table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Tags className="h-4 w-4 text-slate-500" />
            <h2 className="text-base font-bold text-slate-900">
              {selectedCat ? `${selectedCat} Invoices` : 'All Categorized Invoices'}
            </h2>
          </div>
          {selectedCat && (
            <button
              type="button"
              onClick={() => setSelectedCat('')}
              className="text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              Show All
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <th className="px-5 py-3">Vendor / File</th>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Category (Editable)</th>
                <th className="px-5 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-slate-500">
                    No invoices in this category.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="font-semibold text-slate-900 hover:text-sky-600"
                      >
                        {inv.vendor_name || inv.original_filename}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {inv.invoice_number || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={inv.category || 'Other'}
                        onChange={(e) => handleReassign(inv.id, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
                      >
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">
                      {formatCurrency(inv.total_amount, inv.currency)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
