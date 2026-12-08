import { CheckCircle2, AlertTriangle, XCircle, Clock, FileCheck } from 'lucide-react'

const STATUS_MAP = {
  valid: {
    label: 'Valid',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  warning: {
    label: 'Warning',
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: AlertTriangle,
  },
  error: {
    label: 'Error',
    bg: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: XCircle,
  },
  paid: {
    label: 'Paid',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  pending: {
    label: 'Pending',
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Clock,
  },
  overdue: {
    label: 'Overdue',
    bg: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: XCircle,
  },
  confirmed: {
    label: 'Confirmed',
    bg: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: FileCheck,
  },
  needs_review: {
    label: 'Needs Review',
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: AlertTriangle,
  },
  uploaded: {
    label: 'Uploaded',
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Clock,
  },
  extracted: {
    label: 'Extracted',
    bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: FileCheck,
  },
}

export default function StatusBadge({ status, size = 'sm' }) {
  const key = (status || 'pending').toLowerCase()
  const cfg = STATUS_MAP[key] || {
    label: status || 'Unknown',
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Clock,
  }
  const Icon = cfg.icon
  const pad = size === 'xs' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${pad} ${cfg.bg}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  )
}
