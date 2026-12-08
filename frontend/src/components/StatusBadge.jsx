import { CheckCircle2, AlertTriangle, XCircle, Clock, FileCheck } from 'lucide-react'

const STATUS_MAP = {
  valid: {
    label: 'Valid',
    theme: 'success',
    icon: CheckCircle2,
  },
  warning: {
    label: 'Warning',
    theme: 'warning',
    icon: AlertTriangle,
  },
  error: {
    label: 'Error',
    theme: 'danger',
    icon: XCircle,
  },
  paid: {
    label: 'Paid',
    theme: 'success',
    icon: CheckCircle2,
  },
  pending: {
    label: 'Pending',
    theme: 'warning',
    icon: Clock,
  },
  overdue: {
    label: 'Overdue',
    theme: 'danger',
    icon: XCircle,
  },
  confirmed: {
    label: 'Confirmed',
    theme: 'info',
    icon: FileCheck,
  },
  needs_review: {
    label: 'Needs Review',
    theme: 'warning',
    icon: AlertTriangle,
  },
  uploaded: {
    label: 'Uploaded',
    theme: 'neutral',
    icon: Clock,
  },
  extracted: {
    label: 'Extracted',
    theme: 'accent',
    icon: FileCheck,
  },
}

export default function StatusBadge({ status, size = 'sm' }) {
  const key = (status || 'pending').toLowerCase()
  const cfg = STATUS_MAP[key] || {
    label: status || 'Unknown',
    theme: 'neutral',
    icon: Clock,
  }
  const Icon = cfg.icon
  const pad = size === 'xs' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'

  return (
    <span
      className={`status-badge status-${cfg.theme} inline-flex items-center gap-1.5 rounded-full font-medium ${pad}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  )
}
