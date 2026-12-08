import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Search,
  UploadCloud,
  Sparkles,
  Trash2,
  Eye,
  Filter,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { invoicesAPI } from '../services/api'
import StatusBadge from '../components/StatusBadge'
import {
  EXPENSE_CATEGORIES,
  formatCurrency,
  formatDate,
  getErrorMessage,
} from '../utils/formatters'

export default function InvoicesPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [category, setCategory] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('')
  const [validationStatus, setValidationStatus] = useState('')

  const fetchInvoices = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await invoicesAPI.list({
        search: search || undefined,
        category: category || undefined,
        payment_status: paymentStatus || undefined,
        validation_status: validationStatus || undefined,
      })
      setInvoices(res.data || [])
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch invoices'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setSearch(searchParams.get('search') || '')
  }, [searchParams])

  useEffect(() => {
    fetchInvoices()
  }, [search, category, paymentStatus, validationStatus])

  const handleCategoryChange = async (id, newCat) => {
    try {
      await invoicesAPI.updateCategory(id, newCat)
      setInvoices((prev) =>
        prev.map((inv) => (inv.id === id ? { ...inv, category: newCat } : inv))
      )
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update category'))
    }
  }

  const handleTogglePayment = async (inv) => {
    if (!inv.is_confirmed) {
      setError('Human review confirmation is required before approving payment status.')
      return
    }
    const nextStatus = inv.payment_status === 'paid' ? 'pending' : 'paid'
    try {
      const res = await invoicesAPI.approvePayment(inv.id, nextStatus)
      setInvoices((prev) => prev.map((x) => (x.id === inv.id ? res.data : x)))
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update payment status'))
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this invoice permanently?')) return
    try {
      await invoicesAPI.delete(id)
      setInvoices((prev) => prev.filter((inv) => inv.id !== id))
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete invoice'))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">All Invoices</h1>
          <p className="mt-1 text-sm text-slate-500">
            Browse, filter, categorize, validate, and approve your uploaded invoices.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <UploadCloud className="h-4 w-4 text-amber-400" />
          Upload Invoices
        </Link>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              if (e.target.value) {
                setSearchParams({ search: e.target.value })
              } else {
                setSearchParams({})
              }
            }}
            placeholder="Search vendor or invoice #..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
        >
          <option value="">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={validationStatus}
          onChange={(e) => setValidationStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
        >
          <option value="">All Validation States</option>
          <option value="valid">Valid</option>
          <option value="warning">Warning</option>
          <option value="error">Error</option>
          <option value="pending">Pending</option>
        </select>

        <select
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
        >
          <option value="">All Payment States</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="overdue">Overdue</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <th className="px-5 py-3">Vendor / File</th>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Validation</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-slate-500">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-slate-500">
                    <Filter className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                    No matching invoices found.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="font-semibold text-slate-900 hover:text-sky-600"
                      >
                        {inv.vendor_name || inv.original_filename}
                      </Link>
                      <p className="text-xs text-slate-400">{inv.original_filename}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                      {inv.invoice_number || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {formatDate(inv.invoice_date || inv.created_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={inv.category || 'Other'}
                        onChange={(e) => handleCategoryChange(inv.id, e.target.value)}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
                      >
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={inv.validation_status || 'pending'} size="xs" />
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleTogglePayment(inv)}
                        title={
                          inv.is_confirmed
                            ? 'Click to toggle Paid/Pending'
                            : 'Confirm invoice review before approving payment'
                        }
                        className="transition hover:opacity-80"
                      >
                        <StatusBadge status={inv.payment_status || 'pending'} size="xs" />
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(inv.total_amount, inv.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/invoices/${inv.id}`)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Review & Edit"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {inv.status === 'uploaded' && (
                          <button
                            type="button"
                            onClick={() => navigate(`/invoices/${inv.id}`)}
                            className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
                            title="Extract with AI"
                          >
                            <Sparkles className="h-4 w-4" />
                          </button>
                        )}
                        {inv.is_confirmed && inv.payment_status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => handleTogglePayment(inv)}
                            className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                            title="Approve & Mark Paid"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(inv.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete Invoice"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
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
