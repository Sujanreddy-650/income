import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldCheck, RefreshCw, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { invoicesAPI } from '../services/api'
import StatusBadge from '../components/StatusBadge'
import { formatCurrency, getErrorMessage } from '../utils/formatters'

export default function ValidationPage() {
  const navigate = useNavigate()
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [runningId, setRunningId] = useState(null)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await invoicesAPI.list()
      setInvoices(res.data || [])
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load validation data'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleValidate = async (id) => {
    setRunningId(id)
    setError('')
    try {
      const res = await invoicesAPI.validate(id)
      setInvoices((prev) => prev.map((x) => (x.id === id ? res.data : x)))
    } catch (err) {
      setError(getErrorMessage(err, 'Validation check failed'))
    } finally {
      setRunningId(null)
    }
  }

  const counts = {
    valid: invoices.filter((i) => i.validation_status === 'valid').length,
    warning: invoices.filter((i) => i.validation_status === 'warning').length,
    error: invoices.filter((i) => i.validation_status === 'error').length,
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Financial Validation Center
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Deterministic Python Decimal checks for line items, subtotal, discount, GST, total math, missing fields, and duplicate invoice numbers.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          <div>
            <p className="text-xs font-bold text-emerald-700 uppercase">Valid Invoices</p>
            <p className="text-2xl font-bold text-slate-900">{counts.valid}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <AlertTriangle className="h-8 w-8 text-amber-600" />
          <div>
            <p className="text-xs font-bold text-amber-700 uppercase">Warnings</p>
            <p className="text-2xl font-bold text-slate-900">{counts.warning}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-4">
          <XCircle className="h-8 w-8 text-rose-600" />
          <div>
            <p className="text-xs font-bold text-rose-700 uppercase">Errors</p>
            <p className="text-2xl font-bold text-slate-900">{counts.error}</p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading validation checks...
          </div>
        ) : invoices.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No invoices to validate yet.
          </div>
        ) : (
          invoices.map((inv) => {
            const checks = inv.validation_report?.checks || []
            const issues = checks.filter((c) => c.severity !== 'valid')
            return (
              <div
                key={inv.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <ShieldCheck className="h-5 w-5 text-slate-700" />
                    <span className="text-base font-bold text-slate-900">
                      {inv.vendor_name || inv.original_filename}
                    </span>
                    <span className="font-mono text-xs text-slate-500">
                      #{inv.invoice_number || 'NO-NUM'}
                    </span>
                    <StatusBadge status={inv.validation_status} size="xs" />
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(inv.total_amount, inv.currency)}
                    </span>
                    <button
                      type="button"
                      disabled={runningId === inv.id}
                      onClick={() => handleValidate(inv.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${runningId === inv.id ? 'animate-spin' : ''}`}
                      />
                      Re-Validate
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/invoices/${inv.id}`)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Fix / Review
                    </button>
                  </div>
                </div>

                {issues.length > 0 ? (
                  <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                    {issues.map((issue, idx) => (
                      <p
                        key={idx}
                        className={`text-xs font-medium ${
                          issue.severity === 'error' ? 'text-rose-700' : 'text-amber-700'
                        }`}
                      >
                        • [{issue.severity.toUpperCase()}] {issue.message}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-emerald-700">
                    All deterministic financial validation checks passed.
                  </p>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
