import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, CircleDashed } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/StatusBadge'
import { formatAmount, formatDate, formatEGP } from '@/lib/utils'
import type { ReconciledOrder } from '@/types'

interface Props {
  order: ReconciledOrder | null
  onClose: () => void
}

export default function OrderDetailModal({ order, onClose }: Props) {
  return (
    <Dialog open={order !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        {order && (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                Order {order.orderNumber}
                <StatusBadge status={order.reconStatus} />
                {order.hasCODMismatch && (
                  <Badge variant="amber" className="gap-1">
                    <AlertTriangle className="h-3 w-3" /> COD mismatch
                  </Badge>
                )}
              </DialogTitle>
              <DialogDescription>
                Placed {formatDate(order.createdAt)} · {order.city ?? 'Unknown city'}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 md:grid-cols-2">
              <Section title="Shopify">
                <Row label="Customer" value={order.customerName} />
                <Row label="Order total" value={formatEGP(order.orderTotal)} />
                <Row label="Financial status" value={order.financialStatus} />
                <Row label="Fulfillment status" value={order.fulfillmentStatus} />
                <Row label="Created at" value={formatDate(order.createdAt)} />
                <div className="pt-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Items ({order.items.length})
                  </p>
                  {order.items.length === 0 ? (
                    <p className="mt-1 text-sm text-muted-foreground">No line items in export.</p>
                  ) : (
                    <ul className="mt-1 space-y-1 text-sm">
                      {order.items.map((item, index) => (
                        <li key={`${item}-${index}`} className="flex gap-2">
                          <span className="text-muted-foreground">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Section>

              <Section title="Bosta">
                {order.trackingNumber == null ? (
                  <p className="text-sm text-muted-foreground">
                    No Bosta shipment matched this order number.
                  </p>
                ) : (
                  <>
                    <Row label="Tracking" value={order.trackingNumber} />
                    <Row label="Type" value={order.bostaType ?? '—'} />
                    <Row label="Delivery state" value={order.deliveryState ?? '—'} />
                    <Row label="Attempts" value={String(order.deliveryAttempts ?? '—')} />
                    <Row
                      label="COD amount"
                      value={formatEGP(order.codAmount)}
                      hint={
                        order.hasCODMismatch
                          ? `${order.codDifference > 0 ? '+' : ''}${formatAmount(
                              order.codDifference,
                            )} vs Shopify`
                          : undefined
                      }
                      note={
                        order.codSourceTracking &&
                        order.codSourceTracking !== order.trackingNumber
                          ? `from outbound shipment ${order.codSourceTracking}`
                          : undefined
                      }
                    />
                    <Row label="City" value={order.city ?? '—'} />
                    <Row label="Delivered at" value={formatDate(order.deliveredAt)} />
                    <Row label="Exception" value={order.exceptionReason ?? 'N/A'} />
                  </>
                )}

                {order.bostaRecords.length > 1 && (
                  <div className="pt-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      All shipments ({order.bostaRecords.length})
                    </p>
                    <ul className="mt-1 space-y-1 text-xs">
                      {order.bostaRecords.map((record) => (
                        <li key={record.trackingNumber} className="flex flex-wrap gap-x-2">
                          <span className="font-medium">{record.trackingNumber}</span>
                          <span className="text-muted-foreground">{record.type}</span>
                          <span>{record.deliveryState}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Section>
            </div>

            <Section title="Cash cycle">
              {!order.isSettled ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CircleDashed className="h-4 w-4" />
                  Not in the cash cycle export yet — fees and net value are still pending.
                </p>
              ) : (
                <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
                  <Row label="COD collected" value={formatEGP(order.codCollected)} />
                  <Row label="Shipping fees" value={formatEGP(order.shippingFees)} />
                  <Row label="Insurance fees" value={formatEGP(order.insuranceFees)} />
                  <Row label="Collection fees" value={formatEGP(order.collectionFees)} />
                  <Row label="VAT" value={formatEGP(order.vat)} />
                  <Row label="Total fees" value={formatEGP(order.totalFees)} />
                  <Row
                    label="Net value"
                    value={formatEGP(order.netValue)}
                    strong
                    negative={(order.netValue ?? 0) < 0}
                  />
                  <Row label="Cash-out" value={order.cashoutId ?? '—'} />
                  <div className="flex items-center justify-between gap-4 py-1 text-sm">
                    <span className="text-muted-foreground">Payment status</span>
                    <span className="flex items-center gap-1.5 font-medium">
                      {(order.paymentStatus ?? '').toLowerCase() === 'paid' ? (
                        <CheckCircle2 className="h-4 w-4 text-green-600" />
                      ) : (
                        <CircleDashed className="h-4 w-4 text-slate-400" />
                      )}
                      {order.paymentStatus ?? 'Unknown'}
                    </span>
                  </div>
                </div>
              )}
            </Section>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

function Row({
  label,
  value,
  hint,
  note,
  strong,
  negative,
}: {
  label: string
  value: string
  hint?: string
  note?: string
  strong?: boolean
  negative?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="text-right">
        <span
          className={[
            'tabular-nums',
            strong ? 'font-semibold' : 'font-medium',
            negative ? 'text-red-600' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {value}
        </span>
        {hint && <span className="block text-xs text-amber-700">{hint}</span>}
        {note && <span className="block text-xs text-muted-foreground">{note}</span>}
      </span>
    </div>
  )
}
