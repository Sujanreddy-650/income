import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  FileText,
  IndianRupee,
  Calendar,
  CheckCircle2,
  Clock,
  UploadCloud,
  ArrowUpRight,
  AlertTriangle,
  ShieldAlert,
  Users,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { analyticsAPI, invoicesAPI } from '../services/api'
import KpiCard from '../components/KpiCard'
import StatusBadge from '../components/StatusBadge'
import { useWorkspaceMode } from '../contexts/WorkspaceModeContext'
import {
  formatCurrency,
  formatDate,
  EXPENSE_CATEGORIES,
  CATEGORY_COLORS,
  getErrorMessage,
} from '../utils/formatters'

export default function DashboardPage() {
  const navigate = useNavigate()
  const { workspaceMode } = useWorkspaceMode()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [approvingId, setApprovingId] = useState(null)

  const loadDashboard = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await analyticsAPI.dashboard()
      setData(res.data)
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard metrics'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const handleApprovePaid = async (inv) => {
    setApprovingId(inv.id)
    try {
      await invoicesAPI.approvePayment(inv.id, 'paid')
      await loadDashboard()
    } catch (err) {
      setError(getErrorMessage(err, 'Could not update payment status'))
    } finally {
      setApprovingId(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-xl bg-slate-200 lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-xl bg-slate-200" />
        </div>
      </div>
    )
  }

  const kpis = data || {
    total_invoices: 0,
    active_users: 0,
    total_expenses: 0,
    monthly_expenses: 0,
    paid_amount: 0,
    pending_amount: 0,
    recent_invoices: [],
    pending_approvals: [],
    category_breakdown: [],
    monthly_spending: [],
    payment_status_overview: [],
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Financial Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live database metrics across uploaded invoices, validated totals, and pending approvals.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/upload')}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
          >
            <UploadCloud className="h-4 w-4 text-amber-400" />
            Upload Invoice
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Dashboard KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <KpiCard
          title="Active Users"
          value={kpis.active_users}
          subtitle="Enabled accounts"
          icon={Users}
          accent="violet"
        />
        <KpiCard
          title="Total Invoices"
          value={kpis.total_invoices}
          subtitle="Stored in database"
          icon={FileText}
          accent="indigo"
        />
        <KpiCard
          title="Total Expenses"
          value={formatCurrency(kpis.total_expenses)}
          subtitle="All tracked invoices"
          icon={IndianRupee}
          accent="blue"
        />
        <KpiCard
          title="Monthly Expenses"
          value={formatCurrency(kpis.monthly_expenses)}
          subtitle="Current calendar month"
          icon={Calendar}
          accent="amber"
        />
        <KpiCard
          title="Paid Amounts"
          value={formatCurrency(kpis.paid_amount)}
          subtitle="Confirmed & settled"
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          title="Pending Amounts"
          value={formatCurrency(kpis.pending_amount)}
          subtitle="Awaiting approval/payment"
          icon={Clock}
          accent="rose"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Monthly Spending Chart */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Monthly Spending Trend</h2>
              <p className="text-xs text-slate-500">Aggregated invoice totals by month</p>
            </div>
            <Link
              to={workspaceMode === 'personal' ? '/analytics' : '/reports'}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              {workspaceMode === 'personal' ? 'Deep Analytics' : 'View Reports'}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {kpis.monthly_spending.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-sm text-slate-500">
              Upload and save invoices to see monthly spending trends.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={kpis.monthly_spending} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.015} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#29334b" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <Tooltip
                    formatter={(value) => [formatCurrency(value), 'Spending']}
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid rgba(148, 163, 184, 0.2)',
                      background: 'rgba(15, 21, 38, 0.96)',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#a78bfa"
                    strokeWidth={2.5}
                    fill="url(#spendGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Expense Categories & Payment Overview */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          {workspaceMode === 'personal' && (
            <>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Expense Categories</h2>
                  <p className="text-xs text-slate-500">Distribution across categories</p>
                </div>
                <Link
                  to="/categories"
                  className="text-xs font-semibold text-sky-600 hover:text-sky-700"
                >
                  Manage
                </Link>
              </div>
              {kpis.category_breakdown.length === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
                  No categorized expenses yet.
                </div>
              ) : (
                <>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={kpis.category_breakdown}
                          dataKey="total"
                          nameKey="category"
                          cx="50%"
                          cy="50%"
                          innerRadius={42}
                          outerRadius={68}
                          paddingAngle={2}
                        >
                          {kpis.category_breakdown.map((entry) => (
                            <Cell
                              key={entry.category}
                              fill={CATEGORY_COLORS[entry.category] || '#64748b'}
                            />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v) => formatCurrency(v)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {kpis.category_breakdown.slice(0, 5).map((cat) => (
                      <div key={cat.category} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: CATEGORY_COLORS[cat.category] || '#64748b' }}
                          />
                          <span className="font-medium text-slate-700">{cat.category}</span>
                        </div>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(cat.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {/* Payment Status Overview */}
          <div className={workspaceMode === 'personal' ? 'mt-5 border-t border-slate-100 pt-4' : ''}>
            <p className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
              Payment Status Overview
            </p>
            <div className="grid grid-cols-2 gap-2">
              {kpis.payment_status_overview.map((item) => (
                <div
                  key={item.status}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <p className="text-[11px] font-medium text-slate-500 capitalize">
                    {item.status} ({item.count})
                  </p>
                  <p className="text-xs font-bold text-slate-900 tabular-nums">
                    {formatCurrency(item.total)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {workspaceMode === 'personal' && (
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Personal Expense Categories</h2>
              <p className="mt-1 text-xs text-slate-500">
                Browse spending by Food, Shopping, Travel, and more.
              </p>
            </div>
            <Link
              to="/categories"
              className="shrink-0 text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              Manage
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
            {EXPENSE_CATEGORIES.map((category) => {
              const summary = kpis.category_breakdown.find(
                (entry) => entry.category === category
              )
              return (
                <Link
                  key={category}
                  to={`/categories?category=${encodeURIComponent(category)}`}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 transition hover:border-violet-300 hover:bg-white"
                >
                  <span
                    className="mb-2 block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: CATEGORY_COLORS[category] || '#64748b' }}
                  />
                  <p className="truncate text-xs font-semibold text-slate-700">{category}</p>
                  <p className="mt-1 truncate text-sm font-bold text-slate-900 tabular-nums">
                    {formatCurrency(summary?.total || 0)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {summary?.count || 0} invoices
                  </p>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {/* Recent Invoices & Pending Approvals */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Invoices Table */}
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Recent Invoices</h2>
              <p className="text-xs text-slate-500">Latest uploaded and processed records</p>
            </div>
            <Link
              to="/invoices"
              className="text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              View All
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="px-5 py-3">Vendor / Invoice</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Validation</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-5 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kpis.recent_invoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      No invoices uploaded yet.{' '}
                      <Link to="/upload" className="font-semibold text-sky-600 underline">
                        Upload your first invoice
                      </Link>
                      .
                    </td>
                  </tr>
                ) : (
                  kpis.recent_invoices.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => navigate(`/invoices/${inv.id}`)}
                      className="cursor-pointer transition hover:bg-slate-50"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">
                          {inv.vendor_name || inv.original_filename}
                        </p>
                        <p className="text-xs text-slate-500">
                          {inv.invoice_number ? `#${inv.invoice_number}` : 'Unextracted'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {formatDate(inv.invoice_date || inv.created_at)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {inv.category || 'Other'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={inv.validation_status || 'pending'} size="xs" />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={inv.payment_status || 'pending'} size="xs" />
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(inv.total_amount, inv.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pending Approvals */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Pending Approvals</h2>
              <p className="text-xs text-slate-500">Human review required before payment</p>
            </div>
            <ShieldAlert className="h-5 w-5 text-amber-500" />
          </div>

          {kpis.pending_approvals.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No pending invoice approvals.
            </div>
          ) : (
            <div className="space-y-3">
              {kpis.pending_approvals.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="text-sm font-semibold text-slate-900 hover:text-sky-600"
                      >
                        {inv.vendor_name || inv.original_filename}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {inv.invoice_number ? `Invoice #${inv.invoice_number}` : 'Needs Extraction'}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(inv.total_amount, inv.currency)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <StatusBadge
                      status={inv.is_confirmed ? inv.validation_status : 'needs_review'}
                      size="xs"
                    />
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Review
                      </Link>
                      {inv.is_confirmed && (
                        <button
                          type="button"
                          disabled={approvingId === inv.id}
                          onClick={() => handleApprovePaid(inv)}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {approvingId === inv.id ? 'Saving...' : 'Mark Paid'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
