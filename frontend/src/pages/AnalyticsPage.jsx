import { useEffect, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { TrendingUp, Award, Building2, AlertCircle } from 'lucide-react'
import { analyticsAPI } from '../services/api'
import { CATEGORY_COLORS, formatCurrency, getErrorMessage } from '../utils/formatters'

export default function AnalyticsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    analyticsAPI
      .overview()
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err, 'Failed to load analytics')))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading analytics...</div>
  }

  const analytics = data || {
    total_spending: 0,
    monthly_expenses: 0,
    previous_month_expenses: 0,
    month_over_month_change_pct: 0,
    highest_category: null,
    paid_vs_pending: { paid: 0, pending: 0, overdue: 0 },
    category_expenses: [],
    vendor_spending: [],
    monthly_comparison: [],
  }

  const paidPendingData = [
    { name: 'Paid', value: analytics.paid_vs_pending.paid || 0, color: '#34d399' },
    { name: 'Pending', value: analytics.paid_vs_pending.pending || 0, color: '#fbbf24' },
    { name: 'Overdue', value: analytics.paid_vs_pending.overdue || 0, color: '#fb7185' },
  ].filter((x) => x.value > 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Expense Analytics & Insights
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Computed directly from verified database invoice records.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Spending</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrency(analytics.total_spending)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Cumulative spend</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase">This Month</p>
            <TrendingUp className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrency(analytics.monthly_expenses)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Last month: {formatCurrency(analytics.previous_month_expenses)} (
            {analytics.month_over_month_change_pct >= 0 ? '+' : ''}
            {analytics.month_over_month_change_pct}%)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase">Top Category</p>
            <Award className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-xl font-bold text-slate-900">
            {analytics.highest_category?.category || '—'}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            {analytics.highest_category
              ? formatCurrency(analytics.highest_category.total)
              : 'No data'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase">Top Vendor</p>
            <Building2 className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 truncate text-xl font-bold text-slate-900">
            {analytics.vendor_spending[0]?.vendor || '—'}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            {analytics.vendor_spending[0]
              ? formatCurrency(analytics.vendor_spending[0].total)
              : 'No data'}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">
            Monthly Spending Comparison
          </h2>
          {analytics.monthly_comparison.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              No monthly data yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.monthly_comparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#29334b" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <Tooltip
                    formatter={(v) => formatCurrency(v)}
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid rgba(148, 163, 184, 0.2)',
                      background: 'rgba(15, 21, 38, 0.96)',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="paid" name="Paid" fill="#34d399" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="pending" name="Pending" fill="#fbbf24" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">
            Category-wise Spending
          </h2>
          {analytics.category_expenses.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              No category data yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.category_expenses} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#29334b" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={110}
                    tick={{ fontSize: 12, fill: '#cbd5e1' }}
                  />
                  <Tooltip
                    formatter={(v) => formatCurrency(v)}
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid rgba(148, 163, 184, 0.2)',
                      background: 'rgba(15, 21, 38, 0.96)',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="total" radius={[0, 6, 6, 0]}>
                    {analytics.category_expenses.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={CATEGORY_COLORS[entry.category] || '#64748b'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Paid vs Pending & Vendor Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">Paid vs Pending</h2>
          {paidPendingData.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-sm text-slate-500">
              No payment records yet.
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paidPendingData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                  >
                    {paidPendingData.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatCurrency(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="font-medium text-emerald-700">Paid</span>
              <span className="font-bold tabular-nums">
                {formatCurrency(analytics.paid_vs_pending.paid)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium text-amber-700">Pending</span>
              <span className="font-bold tabular-nums">
                {formatCurrency(analytics.paid_vs_pending.pending)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium text-rose-700">Overdue</span>
              <span className="font-bold tabular-nums">
                {formatCurrency(analytics.paid_vs_pending.overdue)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <h2 className="mb-4 text-base font-bold text-slate-900">Vendor-wise Spending</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-2.5">Vendor</th>
                  <th className="py-2.5">Invoices</th>
                  <th className="py-2.5 text-right">Paid</th>
                  <th className="py-2.5 text-right">Total Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.vendor_spending.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No vendor spending recorded yet.
                    </td>
                  </tr>
                ) : (
                  analytics.vendor_spending.map((v) => (
                    <tr key={v.vendor}>
                      <td className="py-3 font-semibold text-slate-900">{v.vendor}</td>
                      <td className="py-3 text-slate-600">{v.count}</td>
                      <td className="py-3 text-right text-emerald-700 tabular-nums">
                        {formatCurrency(v.paid)}
                      </td>
                      <td className="py-3 text-right font-bold text-slate-900 tabular-nums">
                        {formatCurrency(v.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
