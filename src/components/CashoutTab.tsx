import { useMemo, useState } from 'react'
import { CheckCircle2, CircleDashed, Clock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { StatusBadge } from '@/components/StatusBadge'
import { cn } from '@/lib/cn'
import { formatDate, formatEGP, formatNumber } from '@/lib/utils'
import type { CashCycleRecord, CashoutGroup, ReconciliationResult } from '@/types'

interface Props {
  groups: CashoutGroup[]
  result: ReconciliationResult
}

export default function CashoutTab({ groups, result }: Props) {
  const [search, setSearch] = useState('')

  const allCashRecords = useMemo(() => {
    const records: CashCycleRecord[] = [
      ...result.orders.flatMap((o) => o.cashCycleRecords),
      ...result.orphanCashCycleRecords,
    ]
    return records.sort((a, b) => {
      const byCashout = (a.cashoutId ?? '').localeCompare(b.cashoutId ?? '')
      if (byCashout !== 0) return byCashout
      return a.orderReference.localeCompare(b.orderReference, undefined, { numeric: true })
    })
  }, [result])

  const filteredRecords = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return allCashRecords
    return allCashRecords.filter((r) =>
      `${r.orderReference} ${r.customerName ?? ''} ${r.cashoutId ?? ''}`
        .toLowerCase()
        .includes(needle),
    )
  }, [allCashRecords, search])

  const totals = useMemo(
    () => ({
      cod: filteredRecords.reduce((acc, r) => acc + r.cod, 0),
      fees: filteredRecords.reduce((acc, r) => acc + r.totalFees, 0),
      net: filteredRecords.reduce((acc, r) => acc + r.netValue, 0),
    }),
    [filteredRecords],
  )

  if (groups.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-muted-foreground">
          No settlement data found in the cash cycle file.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <CashoutCard key={group.label} group={group} />
        ))}
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-end justify-between gap-4 space-y-0">
          <div>
            <CardTitle>All cash cycle records</CardTitle>
            <CardDescription>
              Every row of the cash cycle export with its fee breakdown.
            </CardDescription>
          </div>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by order, customer or cycle…"
            className="w-full max-w-xs"
          />
        </CardHeader>
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-y px-6 py-3 text-sm">
            <span className="font-medium">{formatNumber(filteredRecords.length)} records</span>
            <span className="text-muted-foreground">
              COD <span className="tabular-nums text-foreground">{formatEGP(totals.cod)}</span>
            </span>
            <span className="text-muted-foreground">
              Fees <span className="tabular-nums text-red-600">{formatEGP(totals.fees)}</span>
            </span>
            <span className="text-muted-foreground">
              Net <span className="tabular-nums text-green-700">{formatEGP(totals.net)}</span>
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order Ref</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">COD</TableHead>
                <TableHead className="text-right">Shipping</TableHead>
                <TableHead className="text-right">Insurance</TableHead>
                <TableHead className="text-right">Collection</TableHead>
                <TableHead className="text-right">VAT</TableHead>
                <TableHead className="text-right">Total Fees</TableHead>
                <TableHead className="text-right">Net</TableHead>
                <TableHead>Cash-out</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Completed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRecords.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={14} className="py-10 text-center text-muted-foreground">
                    No cash cycle records match this search.
                  </TableCell>
                </TableRow>
              ) : (
                filteredRecords.map((record, index) => (
                  <TableRow key={`${record.orderId ?? record.orderReference}-${index}`}>
                    <TableCell className="font-medium">{record.orderReference || '—'}</TableCell>
                    <TableCell className="max-w-[160px] truncate" title={record.customerName ?? ''}>
                      {record.customerName ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {record.orderType ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs">{record.orderStatus ?? '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatEGP(record.cod)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEGP(record.shippingFees)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEGP(record.insuranceFees)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEGP(record.collectionFees)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatEGP(record.vat)}</TableCell>
                    <TableCell className="text-right tabular-nums text-red-600">
                      {formatEGP(record.totalFees)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right tabular-nums',
                        record.netValue < 0 ? 'text-red-600' : 'text-green-700',
                      )}
                    >
                      {formatEGP(record.netValue)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {record.cashoutId ?? '—'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          (record.paymentStatus ?? '').toLowerCase() === 'paid' ? 'green' : 'gray'
                        }
                      >
                        {record.paymentStatus ?? 'Unknown'}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(record.completedAt ?? record.confirmedAt)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

function CashoutCard({ group }: { group: CashoutGroup }) {
  const isUnsettled = group.label === 'Not Yet Settled'

  return (
    <Card className={cn(isUnsettled && 'border-dashed')}>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            {isUnsettled && <Clock className="h-4 w-4 text-muted-foreground" />}
            {group.label}
          </CardTitle>
          <CardDescription>
            {formatNumber(group.orderCount)} orders
            {isUnsettled ? ' in Bosta but not yet in the cash cycle' : ''}
          </CardDescription>
        </div>
        {!isUnsettled && (
          <Badge variant={group.allPaid ? 'green' : group.anyPaid ? 'amber' : 'gray'} className="gap-1">
            {group.allPaid ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <CircleDashed className="h-3 w-3" />
            )}
            {group.allPaid ? 'Paid' : group.anyPaid ? 'Partially paid' : 'Not paid'}
          </Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="divide-y rounded-md border text-sm">
          <SummaryRow
            label="Delivered"
            value={`${formatNumber(group.deliveredCount)} orders`}
            amount={isUnsettled ? 'awaiting fees' : formatEGP(group.deliveredCod)}
          />
          <SummaryRow
            label="Returned"
            value={`${formatNumber(group.returnedCount)} orders`}
            amount={isUnsettled ? 'awaiting fees' : 'fees only'}
          />
          {isUnsettled && (
            <SummaryRow
              label="Still in transit"
              value={`${formatNumber(
                group.orderCount - group.deliveredCount - group.returnedCount,
              )} orders`}
              amount="not billable yet"
            />
          )}
          {!isUnsettled && (
            <>
              <SummaryRow label="Total COD" value="" amount={formatEGP(group.totalCod)} />
              <SummaryRow
                label="Total Fees"
                value=""
                amount={formatEGP(group.totalFees)}
                amountClass="text-red-600"
              />
              <SummaryRow
                label="Net Value"
                value=""
                amount={formatEGP(group.netValue)}
                amountClass={group.netValue < 0 ? 'text-red-600 font-semibold' : 'text-green-700 font-semibold'}
              />
            </>
          )}
        </div>

        {isUnsettled && (
          <div className="max-h-56 divide-y overflow-y-auto rounded-md border scrollbar-thin">
            {group.orders.map((order) => (
              <div key={order.orderNumber} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="font-medium">{order.orderNumber}</span>
                <span className="truncate text-muted-foreground">{order.customerName}</span>
                <span className="ml-auto shrink-0 tabular-nums">{formatEGP(order.orderTotal)}</span>
                <StatusBadge status={order.deliveryStatus} />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function SummaryRow({
  label,
  value,
  amount,
  amountClass,
}: {
  label: string
  value: string
  amount: string
  amountClass?: string
}) {
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
      <span className="text-muted-foreground">{value}</span>
      <span className={cn('ml-auto tabular-nums', amountClass)}>{amount}</span>
    </div>
  )
}
