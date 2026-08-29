import { Badge } from '@/components/ui/badge'
import { statusConfig, type ReconStatus } from '@/types'

/** Hex equivalents of the badge palette, for the Recharts series. */
export const STATUS_HEX: Record<ReconStatus, string> = {
  delivered: '#16a34a',
  returned: '#dc2626',
  in_progress: '#2563eb',
  exchange: '#d97706',
  exception: '#ea580c',
  not_shipped: '#64748b',
  fees_pending: '#9333ea',
}

export function StatusBadge({ status }: { status: ReconStatus }) {
  const config = statusConfig[status]
  return (
    <Badge variant={config.color} className="gap-1 whitespace-nowrap">
      <span aria-hidden>{config.icon}</span>
      {config.label}
    </Badge>
  )
}
