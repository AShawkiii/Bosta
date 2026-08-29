import { useMemo, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertTriangle, Package, RotateCcw, Repeat, TrendingUp } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { STATUS_HEX, StatusBadge } from '@/components/StatusBadge'
import { HIGH_ATTEMPT_THRESHOLD } from '@/lib/reconcile'
import { formatAmount, formatEGP, formatNumber, formatPercent } from '@/lib/utils'
import { statusConfig, type ReconStatus, type ReconciliationResult } from '@/types'

interface Props {
  result: ReconciliationResult
  onShowOrders: () => void
}

const DONUT_ORDER: ReconStatus[] = [
  'delivered',
  'returned',
  'in_progress',
  'exchange',
  'exception',
  'not_shipped',
]

export default function DashboardTab({ result, onShowOrders }: Props) {
  const { summary, orders } = result

  const donutData = useMemo(
    () =>
      DONUT_ORDER.map((status) => ({
        status,
        name: statusConfig[status].label,
        value: summary.deliveryCounts[status],
      })).filter((d) => d.value > 0),
    [summary],
  )

  const cityData = useMemo(() => summary.cityCounts.slice(0, 5), [summary])

  const codMismatches = useMemo(() => orders.filter((o) => o.hasCODMismatch), [orders])
  const notShipped = useMemo(
    () => orders.filter((o) => o.deliveryStatus === 'not_shipped'),
    [orders],
  )
  const highAttempts = useMemo(
    () => orders.filter((o) => (o.deliveryAttempts ?? 0) >= HIGH_ATTEMPT_THRESHOLD),
    [orders],
  )

  const total = summary.totalOrders

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Orders"
          value={formatNumber(total)}
          hint={`${formatNumber(summary.cityCounts.length)} cities`}
          icon={<Package className="h-4 w-4" />}
        />
        <StatCard
          label="Delivered"
          value={formatNumber(summary.deliveryCounts.delivered)}
          hint={formatPercent(summary.deliveryCounts.delivered, total)}
          accent="text-green-600"
        />
        <StatCard
          label="Returned"
          value={formatNumber(summary.deliveryCounts.returned)}
          hint={formatPercent(summary.deliveryCounts.returned, total)}
          accent="text-red-600"
          icon={<RotateCcw className="h-4 w-4" />}
        />
        <StatCard
          label="In Progress"
          value={formatNumber(summary.deliveryCounts.in_progress)}
          hint={formatPercent(summary.deliveryCounts.in_progress, total)}
          accent="text-blue-600"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total COD Collected"
          value={formatAmount(summary.totalCodCollected)}
          hint="EGP — settled cycles"
        />
        <StatCard
          label="Total Bosta Fees"
          value={formatAmount(summary.totalFees)}
          hint="EGP — shipping, insurance, collection, VAT"
          accent="text-red-600"
        />
        <StatCard
          label="Net Cash Earned"
          value={formatAmount(summary.totalNetValue)}
          hint="EGP — COD minus fees"
          accent="text-green-700"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Exceptions"
          value={formatNumber(
            summary.codMismatchCount + summary.notShippedCount + summary.deliveryCounts.exception,
          )}
          hint={`${summary.codMismatchCount} COD mismatch · ${summary.notShippedCount} not shipped`}
          accent="text-orange-600"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Delivery Status Breakdown</CardTitle>
            <CardDescription>Orders by their latest Bosta delivery state.</CardDescription>
          </CardHeader>
          <CardContent>
            {donutData.length === 0 ? (
              <EmptyChart />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={70}
                    outerRadius={110}
                    paddingAngle={2}
                  >
                    {donutData.map((entry) => (
                      <Cell key={entry.status} fill={STATUS_HEX[entry.status]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      `${formatNumber(value)} (${formatPercent(value, total)})`,
                      name,
                    ]}
                  />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Cities</CardTitle>
            <CardDescription>Five destinations with the most orders.</CardDescription>
          </CardHeader>
          <CardContent>
            {cityData.length === 0 ? (
              <EmptyChart />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={cityData} layout="vertical" margin={{ left: 24, right: 24 }}>
                  <XAxis type="number" allowDecimals={false} fontSize={12} />
                  <YAxis type="category" dataKey="city" width={120} fontSize={12} />
                  <Tooltip formatter={(value: number) => [formatNumber(value), 'Orders']} />
                  <Bar dataKey="count" fill="#2563eb" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Exceptions</CardTitle>
            <CardDescription>Orders that need a manual look.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={onShowOrders}>
            Open orders table
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-3">
          <ExceptionList
            title="COD mismatch"
            description="Bosta COD differs from the Shopify total by more than 10 EGP."
            icon={<AlertTriangle className="h-4 w-4 text-amber-600" />}
            rows={codMismatches.map((o) => ({
              key: o.orderNumber,
              primary: o.orderNumber,
              secondary: o.customerName,
              detail: `${formatEGP(o.orderTotal)} → ${formatEGP(o.codAmount)} (${
                o.codDifference > 0 ? '+' : ''
              }${formatAmount(o.codDifference)})`,
              status: o.reconStatus,
            }))}
          />
          <ExceptionList
            title="Not shipped"
            description="In Shopify but with no matching Bosta shipment."
            icon={<Package className="h-4 w-4 text-slate-500" />}
            rows={notShipped.map((o) => ({
              key: o.orderNumber,
              primary: o.orderNumber,
              secondary: o.customerName,
              detail: `${formatEGP(o.orderTotal)} · ${o.fulfillmentStatus}`,
              status: o.reconStatus,
            }))}
          />
          <ExceptionList
            title={`${HIGH_ATTEMPT_THRESHOLD}+ delivery attempts`}
            description="Repeated failed delivery attempts."
            icon={<Repeat className="h-4 w-4 text-orange-600" />}
            rows={highAttempts.map((o) => ({
              key: o.orderNumber,
              primary: o.orderNumber,
              secondary: o.customerName,
              detail: `${o.deliveryAttempts} attempts · ${o.exceptionReason ?? o.deliveryState ?? '—'}`,
              status: o.reconStatus,
            }))}
          />
        </CardContent>
      </Card>

      {(result.orphanBostaOrders.length > 0 || result.orphanCashCycleRecords.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>Unmatched records</CardTitle>
            <CardDescription>
              Rows whose order reference matched no Shopify order — usually a manual shipment or an
              order placed outside the exported date range.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-md border p-4">
              <p className="text-sm font-medium">Bosta shipments</p>
              <p className="mt-1 text-2xl font-semibold">
                {formatNumber(result.orphanBostaOrders.length)}
              </p>
              <p className="mt-2 line-clamp-3 text-xs text-muted-foreground">
                {result.orphanBostaOrders
                  .slice(0, 12)
                  .map((r) => r.orderReference || r.trackingNumber)
                  .join(', ') || '—'}
              </p>
            </div>
            <div className="rounded-md border p-4">
              <p className="text-sm font-medium">Cash cycle rows</p>
              <p className="mt-1 text-2xl font-semibold">
                {formatNumber(result.orphanCashCycleRecords.length)}
              </p>
              <p className="mt-2 line-clamp-3 text-xs text-muted-foreground">
                {result.orphanCashCycleRecords
                  .slice(0, 12)
                  .map((r) => r.orderReference || r.orderId)
                  .join(', ') || '—'}
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function StatCard({
  label,
  value,
  hint,
  accent,
  icon,
}: {
  label: string
  value: string
  hint?: string
  accent?: string
  icon?: ReactNode
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{label}</span>
          {icon}
        </div>
        <p className={`mt-2 text-3xl font-semibold tabular-nums ${accent ?? ''}`}>{value}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

function EmptyChart() {
  return (
    <div className="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
      No data to chart.
    </div>
  )
}

interface ExceptionRow {
  key: string
  primary: string
  secondary: string
  detail: string
  status: ReconStatus
}

function ExceptionList({
  title,
  description,
  icon,
  rows,
}: {
  title: string
  description: string
  icon: ReactNode
  rows: ExceptionRow[]
}) {
  return (
    <div className="rounded-md border">
      <div className="border-b p-3">
        <p className="flex items-center gap-2 text-sm font-medium">
          {icon}
          {title}
          <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {formatNumber(rows.length)}
          </span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="max-h-64 divide-y overflow-y-auto scrollbar-thin">
        {rows.length === 0 ? (
          <p className="p-3 text-xs text-muted-foreground">Nothing flagged. 🎉</p>
        ) : (
          rows.map((row) => (
            <div key={row.key} className="flex items-start gap-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{row.primary}</p>
                <p className="truncate text-xs text-muted-foreground">{row.secondary}</p>
                <p className="mt-0.5 text-xs tabular-nums text-slate-600">{row.detail}</p>
              </div>
              <StatusBadge status={row.status} />
            </div>
          ))
        )}
      </div>
    </div>
  )
}
