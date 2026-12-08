export default function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'blue',
  trend,
}) {
  const glows = {
    blue: 'rgba(56, 189, 248, 0.16)',
    amber: 'rgba(251, 191, 36, 0.12)',
    emerald: 'rgba(52, 211, 153, 0.12)',
    indigo: 'rgba(139, 92, 246, 0.18)',
    rose: 'rgba(251, 113, 133, 0.13)',
  }

  return (
    <div className="kpi-card p-5" style={{ '--kpi-glow': glows[accent] || glows.blue }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className="kpi-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <Icon className="h-5 w-5" strokeWidth={1.8} />
          </div>
        )}
      </div>
      {trend && (
        <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs font-medium text-slate-600">
          {trend}
        </div>
      )}
    </div>
  )
}
