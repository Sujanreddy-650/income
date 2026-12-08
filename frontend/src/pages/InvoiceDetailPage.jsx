import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  Save,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Trash2,
  Download,
  FileText,
  Loader2,
  Bot,
} from 'lucide-react'
import { invoicesAPI, reportsAPI } from '../services/api'
import StatusBadge from '../components/StatusBadge'
import { useWorkspaceMode } from '../contexts/WorkspaceModeContext'
import {
  EXPENSE_CATEGORIES,
  formatCurrency,
  getErrorMessage,
} from '../utils/formatters'

export default function InvoiceDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { workspaceMode } = useWorkspaceMode()
  const [invoice, setInvoice] = useState(null)
  const [form, setForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [validating, setValidating] = useState(false)
  const [summarizing, setSummarizing] = useState(false)
  const [provider, setProvider] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [activeTab, setActiveTab] = useState('review')

  const syncForm = (inv) => {
    setForm({
      vendor_name: inv.vendor_name || '',
      vendor_address: inv.vendor_address || '',
      invoice_number: inv.invoice_number || '',
      invoice_date: inv.invoice_date || '',
      due_date: inv.due_date || '',
      currency: inv.currency || 'INR',
      subtotal: inv.subtotal ?? '0.00',
      discount: inv.discount ?? '0.00',
      gst_rate: inv.gst_rate ?? '0.00',
      gst_amount: inv.gst_amount ?? '0.00',
      tax_amount: inv.tax_amount ?? '0.00',
      total_amount: inv.total_amount ?? '0.00',
      payment_method: inv.payment_method || '',
      payment_status: inv.payment_status || 'pending',
      category: inv.category || 'Other',
      notes: inv.notes || '',
      is_confirmed: Boolean(inv.is_confirmed),
      items: (inv.items || []).map((it) => ({
        product_name: it.product_name || '',
        description: it.description || '',
        quantity: it.quantity ?? '1',
        unit_price: it.unit_price ?? '0.00',
        line_total: it.line_total ?? '0.00',
      })),
    })
  }

  const loadInvoice = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await invoicesAPI.get(id)
      setInvoice(res.data)
      syncForm(res.data)
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load invoice'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInvoice()
  }, [id])

  useEffect(() => {
    if (workspaceMode === 'personal' && activeTab === 'summary') {
      setActiveTab('review')
    }
  }, [workspaceMode, activeTab])

  const handleExtract = async () => {
    setExtracting(true)
    setError('')
    setSuccess('')
    try {
      const res = await invoicesAPI.extract(id, provider || undefined)
      setInvoice(res.data)
      syncForm(res.data)
      setSuccess('OCR and AI extraction completed. Please review and confirm fields before finalizing.')
    } catch (err) {
      setError(getErrorMessage(err, 'Extraction failed'))
    } finally {
      setExtracting(false)
    }
  }

  const handleItemChange = (index, field, value) => {
    setForm((prev) => {
      const nextItems = prev.items.map((item, idx) => {
        if (idx !== index) return item
        const updated = { ...item, [field]: value }
        if (field === 'quantity' || field === 'unit_price') {
          const q = parseFloat(updated.quantity) || 0
          const p = parseFloat(updated.unit_price) || 0
          updated.line_total = (q * p).toFixed(2)
        }
        return updated
      })
      return { ...prev, items: nextItems }
    })
  }

  const addItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          product_name: '',
          description: '',
          quantity: '1',
          unit_price: '0.00',
          line_total: '0.00',
        },
      ],
    }))
  }

  const removeItem = (idx) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }))
  }

  const handleSave = async (confirmNow = false) => {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const payload = {
        ...form,
        is_confirmed: confirmNow ? true : form.is_confirmed,
      }
      const res = await invoicesAPI.update(id, payload)
      setInvoice(res.data)
      syncForm(res.data)
      setSuccess(
        confirmNow
          ? 'Invoice verified, confirmed, and validated successfully.'
          : 'Draft changes saved and re-validated.'
      )
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save changes'))
    } finally {
      setSaving(false)
    }
  }

  const handleValidate = async () => {
    setValidating(true)
    setError('')
    try {
      const res = await invoicesAPI.validate(id)
      setInvoice(res.data)
      syncForm(res.data)
      setSuccess('Deterministic Python Decimal validation completed.')
    } catch (err) {
      setError(getErrorMessage(err, 'Validation failed'))
    } finally {
      setValidating(false)
    }
  }

  const handleGenerateSummary = async () => {
    setSummarizing(true)
    setError('')
    try {
      const res = await invoicesAPI.generateSummary(id, provider || undefined)
      setInvoice(res.data)
      setActiveTab('summary')
      setSuccess('AI Invoice Summary generated.')
    } catch (err) {
      setError(getErrorMessage(err, 'Could not generate AI summary'))
    } finally {
      setSummarizing(false)
    }
  }

  const handleDownloadPdf = async () => {
    try {
      const res = await reportsAPI.invoicePdf(id)
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `invoice_${invoice.invoice_number || id}.pdf`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to download PDF report'))
    }
  }

  const handleDownloadOriginal = async () => {
    try {
      const res = await invoicesAPI.downloadFile(id)
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = invoice.original_filename || `invoice_${id}`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to download original file'))
    }
  }

  if (loading || !form) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-slate-500" />
      </div>
    )
  }

  const validationChecks = invoice?.validation_report?.checks || []

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/invoices')}
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">
                {invoice.vendor_name || invoice.original_filename}
              </h1>
              <StatusBadge status={invoice.validation_status} size="xs" />
              <StatusBadge status={invoice.payment_status} size="xs" />
              {invoice.is_confirmed ? (
                <StatusBadge status="confirmed" size="xs" />
              ) : (
                <StatusBadge status="needs_review" size="xs" />
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              File: {invoice.original_filename} • Provider: {invoice.ai_provider_used || 'Not extracted yet'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">Default AI Provider</option>
            <option value="gemini">Google Gemini</option>
            <option value="groq">Groq</option>
          </select>

          <button
            type="button"
            disabled={extracting}
            onClick={handleExtract}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
          >
            {extracting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {extracting ? 'Extracting...' : 'Run OCR & AI Extraction'}
          </button>

          {workspaceMode === 'retailer' && (
            <button
              type="button"
              disabled={summarizing}
              onClick={handleGenerateSummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {summarizing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bot className="h-3.5 w-3.5 text-indigo-600" />
              )}
              Generate Summary
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            PDF Report
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-200">
        {[
          { key: 'review', label: 'Review & Correction' },
          { key: 'validation', label: `Validation (${validationChecks.length})` },
          ...(workspaceMode === 'retailer' ? [{ key: 'summary', label: 'AI Invoice Summary' }] : []),
          { key: 'ocr', label: 'Raw OCR Text' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === tab.key
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'review' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Editable Form */}
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Vendor & Invoice Metadata
                </h2>
                <button
                  type="button"
                  onClick={handleDownloadOriginal}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Download Original File
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Vendor Name
                  </label>
                  <input
                    type="text"
                    value={form.vendor_name}
                    onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Invoice Number
                  </label>
                  <input
                    type="text"
                    value={form.invoice_number}
                    onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Vendor Address
                  </label>
                  <input
                    type="text"
                    value={form.vendor_address}
                    onChange={(e) => setForm({ ...form, vendor_address: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Invoice Date (YYYY-MM-DD)
                  </label>
                  <input
                    type="text"
                    value={form.invoice_date}
                    onChange={(e) => setForm({ ...form, invoice_date: e.target.value })}
                    placeholder="2026-12-07"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Due Date (YYYY-MM-DD)
                  </label>
                  <input
                    type="text"
                    value={form.due_date}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    placeholder="2026-12-21"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Expense Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Payment Method
                  </label>
                  <input
                    type="text"
                    value={form.payment_method}
                    onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                    placeholder="UPI / Card / Bank Transfer"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Line Items */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Line Items</h2>
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Item
                </button>
              </div>

              {form.items.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  No line items yet. Click "Add Item" or run OCR & AI Extraction.
                </p>
              ) : (
                <div className="space-y-3">
                  {form.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-4">
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Product / Service
                        </label>
                        <input
                          type="text"
                          value={item.product_name}
                          onChange={(e) =>
                            handleItemChange(idx, 'product_name', e.target.value)
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Description
                        </label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            handleItemChange(idx, 'description', e.target.value)
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Qty
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={item.quantity}
                          onChange={(e) =>
                            handleItemChange(idx, 'quantity', e.target.value)
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Unit Price
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) =>
                            handleItemChange(idx, 'unit_price', e.target.value)
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <div className="flex items-end justify-between gap-1 sm:col-span-2">
                        <div className="flex-1">
                          <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                            Line Total
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={item.line_total}
                            onChange={(e) =>
                              handleItemChange(idx, 'line_total', e.target.value)
                            }
                            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold tabular-nums"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Totals & Confirmation Sidebar */}
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-4 text-base font-bold text-slate-900">
                Financial Totals
              </h2>
              <div className="space-y-3">
                {[
                  { key: 'subtotal', label: 'Subtotal' },
                  { key: 'discount', label: 'Discount' },
                  { key: 'gst_rate', label: 'GST Rate (%)' },
                  { key: 'gst_amount', label: 'GST Amount' },
                  { key: 'tax_amount', label: 'Other / Total Tax' },
                  { key: 'total_amount', label: 'Total Amount' },
                ].map((f) => (
                  <div key={f.key} className="flex items-center justify-between gap-3">
                    <label className="text-xs font-semibold text-slate-600">
                      {f.label}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={form[f.key]}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-right text-sm font-semibold tabular-nums"
                    />
                  </div>
                ))}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Payment Status (Human Approval)
                  </label>
                  <select
                    value={form.payment_status}
                    disabled={!form.is_confirmed && form.payment_status !== 'paid'}
                    onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                    <option value="overdue">Overdue</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Review Notes
                  </label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Confirm & Save Invoice
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Draft Only
                </button>
                <button
                  type="button"
                  disabled={validating}
                  onClick={handleValidate}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {validating ? 'Validating...' : 'Re-run Decimal Validation'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'validation' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Deterministic Financial Validation Report
              </h2>
              <p className="text-xs text-slate-500">
                All math is verified server-side with Python Decimal precision — AI never performs final financial calculations.
              </p>
            </div>
            <StatusBadge status={invoice.validation_status} />
          </div>

          {validationChecks.length === 0 ? (
            <p className="text-sm text-slate-500">
              No validation checks recorded yet. Click "Re-run Decimal Validation" in Review.
            </p>
          ) : (
            <div className="space-y-2.5">
              {validationChecks.map((chk, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-3 rounded-lg border p-3.5 ${
                    chk.severity === 'error'
                      ? 'border-rose-200 bg-rose-50/70'
                      : chk.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50/70'
                      : 'border-emerald-200 bg-emerald-50/60'
                  }`}
                >
                  {chk.severity === 'error' ? (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  ) : chk.severity === 'warning' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  )}
                  <div>
                    <p className="text-xs font-bold text-slate-900 uppercase">
                      {chk.check}
                    </p>
                    <p className="text-sm text-slate-700">{chk.message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'summary' && workspaceMode === 'retailer' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                AI Intelligent Invoice Summary
              </h2>
              <p className="text-xs text-slate-500">
                Combines verified financial totals, validation findings, and AI insight.
              </p>
            </div>
            <button
              type="button"
              disabled={summarizing}
              onClick={handleGenerateSummary}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {summarizing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              )}
              {invoice.ai_summary ? 'Regenerate Summary' : 'Generate Summary'}
            </button>
          </div>

          {!invoice.ai_summary ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              Click "Generate Summary" to produce an intelligent executive breakdown for this invoice.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {Object.entries(invoice.ai_summary).map(([key, val]) => (
                <div
                  key={key}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                >
                  <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                    {key.replace(/_/g, ' ')}
                  </p>
                  <div className="mt-1.5 text-sm text-slate-800">
                    {Array.isArray(val) ? (
                      val.length > 0 ? (
                        <ul className="list-disc space-y-1 pl-4">
                          {val.map((item, i) => (
                            <li key={i}>{String(item)}</li>
                          ))}
                        </ul>
                      ) : (
                        'None'
                      )
                    ) : typeof val === 'number' ? (
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(val, invoice.currency)}
                      </span>
                    ) : (
                      String(val || '—')
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'ocr' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="mb-3 text-base font-bold text-slate-900">Raw Extracted OCR Text</h2>
          <pre className="max-h-[480px] overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-slate-100">
            {invoice.raw_ocr_text || 'No OCR text extracted yet. Click "Run OCR & AI Extraction" above.'}
          </pre>
        </div>
      )}
    </div>
  )
}
