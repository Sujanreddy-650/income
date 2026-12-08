import { useEffect, useState } from 'react'
import {
  FileText,
  FileSpreadsheet,
  Download,
  Calendar,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import { reportsAPI, invoicesAPI } from '../services/api'
import { formatCurrency, getErrorMessage } from '../utils/formatters'

export default function ReportsPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [summary, setSummary] = useState(null)
  const [invoices, setInvoices] = useState([])
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('')
  const [downloading, setDownloading] = useState('')
  const [error, setError] = useState('')

  const loadSummary = async (targetMonth) => {
    setError('')
    try {
      const [sumRes, invRes] = await Promise.all([
        reportsAPI.monthlySummary(targetMonth),
        invoicesAPI.list(),
      ])
      setSummary(sumRes.data)
      setInvoices(invRes.data || [])
      if (invRes.data?.length && !selectedInvoiceId) {
        setSelectedInvoiceId(String(invRes.data[0].id))
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load financial summary'))
    }
  }

  useEffect(() => {
    loadSummary(month)
  }, [month])

  const triggerDownload = async (key, requestFn, filename) => {
    setDownloading(key)
    setError('')
    try {
      const res = await requestFn()
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(getErrorMessage(err, 'Report download failed'))
    } finally {
      setDownloading('')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Financial Reports & Exports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Generate production PDF and Excel reports directly from your live database records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-500" />
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Report Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Individual Invoice PDF */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <FileText className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-base font-bold text-slate-900">Individual Invoice PDF</h2>
              <p className="mt-1 text-xs text-slate-500">
                Download a formatted PDF invoice sheet with line items, taxes, and validation summary.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <select
                  value={selectedInvoiceId}
                  onChange={(e) => setSelectedInvoiceId(e.target.value)}
                  className="min-w-[180px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  {invoices.length === 0 && <option value="">No invoices available</option>}
                  {invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      #{inv.invoice_number || inv.id} — {inv.vendor_name || inv.original_filename}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedInvoiceId || downloading === 'single'}
                  onClick={() =>
                    triggerDownload(
                      'single',
                      () => reportsAPI.invoicePdf(selectedInvoiceId),
                      `invoice_${selectedInvoiceId}.pdf`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {downloading === 'single' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download PDF
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Combined Invoice PDF */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <FileText className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-base font-bold text-slate-900">Combined Invoice Ledger PDF</h2>
              <p className="mt-1 text-xs text-slate-500">
                Full multi-invoice ledger containing all invoices, categories, validation states, and totals.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  disabled={downloading === 'combined'}
                  onClick={() =>
                    triggerDownload(
                      'combined',
                      () => reportsAPI.combinedPdf(),
                      'invoicepilot_combined_invoices.pdf'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {downloading === 'combined' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download Combined PDF
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Monthly Expense PDF */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <FileText className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-base font-bold text-slate-900">Monthly Expense PDF ({month})</h2>
              <p className="mt-1 text-xs text-slate-500">
                Executive monthly financial report with category breakdown and itemized expenses for {month}.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  disabled={downloading === 'monthly'}
                  onClick={() =>
                    triggerDownload(
                      'monthly',
                      () => reportsAPI.monthlyPdf(month),
                      `monthly_expenses_${month}.pdf`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {downloading === 'monthly' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download Monthly PDF
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Excel Expense Report */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-base font-bold text-slate-900">Excel Expense Workbook (.xlsx)</h2>
              <p className="mt-1 text-xs text-slate-500">
                Multi-sheet OpenPyXL workbook with Summary, Invoices, Line Items, and Category Breakdown tabs.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  disabled={downloading === 'excel'}
                  onClick={() =>
                    triggerDownload(
                      'excel',
                      () => reportsAPI.excelReport(),
                      'invoicepilot_expense_report.xlsx'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {downloading === 'excel' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download Excel (.xlsx)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Financial Summary Preview */}
      {summary && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">
            Monthly Financial Summary — {summary.month}
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Invoices</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{summary.invoice_count}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Total Spend</p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(summary.total_amount)}
              </p>
            </div>
            <div className="rounded-lg bg-emerald-50 p-3.5">
              <p className="text-xs text-emerald-700">Paid</p>
              <p className="mt-1 text-xl font-bold text-emerald-800 tabular-nums">
                {formatCurrency(summary.paid_amount)}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50 p-3.5">
              <p className="text-xs text-amber-700">Pending</p>
              <p className="mt-1 text-xl font-bold text-amber-800 tabular-nums">
                {formatCurrency(summary.pending_amount)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
