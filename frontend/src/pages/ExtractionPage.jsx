import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sparkles, Loader2, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react'
import { invoicesAPI } from '../services/api'
import StatusBadge from '../components/StatusBadge'
import { formatDate, formatCurrency, getErrorMessage } from '../utils/formatters'

export default function ExtractionPage() {
  const navigate = useNavigate()
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [extractingId, setExtractingId] = useState(null)
  const [provider, setProvider] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await invoicesAPI.list()
      setInvoices(res.data || [])
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load invoices'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleExtract = async (id) => {
    setExtractingId(id)
    setError('')
    setMessage('')
    try {
      await invoicesAPI.extract(id, provider || undefined)
      setMessage(`Invoice #${id} extracted successfully. Opening review screen...`)
      await load()
    } catch (err) {
      setError(getErrorMessage(err, 'Extraction failed'))
    } finally {
      setExtractingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            OCR & AI Extraction Queue
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Run PyMuPDF/Tesseract OCR and structured AI parsing with Gemini or Groq.
          </p>
        </div>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
        >
          <option value="">Use Default AI Provider</option>
          <option value="gemini">Google Gemini</option>
          <option value="groq">Groq</option>
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <th className="px-5 py-3">Document</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">AI Provider</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Loading documents...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No uploaded invoices yet.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{inv.original_filename}</p>
                      <p className="text-xs text-slate-400">
                        Uploaded {formatDate(inv.created_at)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={inv.status} size="xs" />
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-600 uppercase">
                      {inv.ai_provider_used || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-sm text-slate-700">
                      {inv.vendor_name || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                      {formatCurrency(inv.total_amount, inv.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={extractingId === inv.id}
                          onClick={() => handleExtract(inv.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
                        >
                          {extractingId === inv.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          {inv.status === 'uploaded' ? 'Extract' : 'Re-Extract'}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/invoices/${inv.id}`)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Review <ArrowRight className="h-3.5 w-3.5" />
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
