import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Eye, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { StatusBadge } from '@/components/StatusBadge'
import OrderDetailModal from '@/components/OrderDetailModal'
import { cn } from '@/lib/cn'
import { formatAmount, formatEGP, formatNumber } from '@/lib/utils'
import { statusConfig, type ReconStatus, type ReconciledOrder } from '@/types'

const ALL = '__all__'
const NOT_SETTLED = '__not_settled__'

type SortKey = 'orderNumber' | 'customerName' | 'orderTotal' | 'reconStatus' | 'netValue' | 'createdAt'
type SortDir = 'asc' | 'desc'

const STATUS_OPTIONS: ReconStatus[] = [
  'delivered',
  'returned',
  'in_progress',
  'exchange',
  'exception',
  'not_shipped',
  'fees_pending',
]

export default function OrdersTable({ orders }: { orders: ReconciledOrder[] }) {
  const [status, setStatus] = useState<string>(ALL)
  const [city, setCity] = useState<string>(ALL)
  const [cashout, setCashout] = useState<string>(ALL)
  const [search, setSearch] = useState('')
  const [mismatchOnly, setMismatchOnly] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('createdAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [selected, setSelected] = useState<ReconciledOrder | null>(null)

  const cities = useMemo(
    () =>
      [...new Set(orders.map((o) => o.city?.trim()).filter((c): c is string => !!c))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [orders],
  )

  const cashouts = useMemo(
    () =>
      [...new Set(orders.map((o) => o.cashoutId).filter((c): c is string => !!c))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [orders],
  )

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return orders.filter((order) => {
      if (status !== ALL && order.reconStatus !== status) return false
      if (city !== ALL && (order.city?.trim() ?? '') !== city) return false
      if (cashout === NOT_SETTLED && order.cashoutId) return false
      if (cashout !== ALL && cashout !== NOT_SETTLED && order.cashoutId !== cashout) return false
      if (mismatchOnly && !order.hasCODMismatch) return false
      if (needle) {
        const haystack = `${order.orderNumber} ${order.customerName} ${order.trackingNumber ?? ''}`
        if (!haystack.toLowerCase().includes(needle)) return false
      }
      return true
    })
  }, [orders, status, city, cashout, mismatchOnly, search])

  const sorted = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'orderTotal':
          return (a.orderTotal - b.orderTotal) * dir
        case 'netValue':
          return ((a.netValue ?? 0) - (b.netValue ?? 0)) * dir
        case 'createdAt':
          return ((a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0)) * dir
        case 'customerName':
          return a.customerName.localeCompare(b.customerName) * dir
        case 'reconStatus':
          return (
            statusConfig[a.reconStatus].label.localeCompare(statusConfig[b.reconStatus].label) * dir
          )
        default:
          return (
            a.orderNumber.localeCompare(b.orderNumber, undefined, { numeric: true }) * dir
          )
      }
    })
  }, [filtered, sortKey, sortDir])

  const totals = useMemo(
    () => ({
      orderTotal: sorted.reduce((acc, o) => acc + o.orderTotal, 0),
      cod: sorted.reduce((acc, o) => acc + (o.codCollected ?? 0), 0),
      fees: sorted.reduce((acc, o) => acc + (o.totalFees ?? 0), 0),
      net: sorted.reduce((acc, o) => acc + (o.netValue ?? 0), 0),
    }),
    [sorted],
  )

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'orderNumber' || key === 'customerName' ? 'asc' : 'desc')
    }
  }

  const filtersActive =
    status !== ALL || city !== ALL || cashout !== ALL || mismatchOnly || search.trim() !== ''

  function resetFilters() {
    setStatus(ALL)
    setCity(ALL)
    setCashout(ALL)
    setSearch('')
    setMismatchOnly(false)
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Order number, customer or tracking…"
                className="pl-9"
              />
            </div>
          </div>

          <FilterSelect
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              { value: ALL, label: 'All statuses' },
              ...STATUS_OPTIONS.map((s) => ({ value: s, label: statusConfig[s].label })),
            ]}
          />

          <FilterSelect
            label="City"
            value={city}
            onChange={setCity}
            options={[
              { value: ALL, label: 'All cities' },
              ...cities.map((c) => ({ value: c, label: c })),
            ]}
          />

          <FilterSelect
            label="Cash-out"
            value={cashout}
            onChange={setCashout}
            options={[
              { value: ALL, label: 'All cycles' },
              ...cashouts.map((c) => ({ value: c, label: c })),
              { value: NOT_SETTLED, label: 'Not settled' },
            ]}
          />

          <div className="flex items-center gap-2 pb-2.5">
            <Switch id="mismatch" checked={mismatchOnly} onCheckedChange={setMismatchOnly} />
            <label htmlFor="mismatch" className="cursor-pointer text-sm">
              COD mismatch only
            </label>
          </div>

          {filtersActive && (
            <Button variant="ghost" size="sm" className="mb-1" onClick={resetFilters}>
              <X className="h-4 w-4" /> Clear
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b px-4 py-3 text-sm">
            <span className="font-medium">
              {formatNumber(sorted.length)} of {formatNumber(orders.length)} orders
            </span>
            <span className="text-muted-foreground">
              Order value <span className="tabular-nums text-foreground">{formatEGP(totals.orderTotal)}</span>
            </span>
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
                <SortableHead label="Order #" sortKey="orderNumber" active={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortableHead label="Customer" sortKey="customerName" active={sortKey} dir={sortDir} onSort={toggleSort} />
                <TableHead>Items</TableHead>
                <SortableHead label="Order Total" sortKey="orderTotal" active={sortKey} dir={sortDir} onSort={toggleSort} className="text-right" />
                <SortableHead label="Status" sortKey="reconStatus" active={sortKey} dir={sortDir} onSort={toggleSort} />
                <TableHead>Tracking</TableHead>
                <TableHead className="text-right">Attempts</TableHead>
                <TableHead className="text-right">COD</TableHead>
                <TableHead className="text-right">Fees</TableHead>
                <SortableHead label="Net" sortKey="netValue" active={sortKey} dir={sortDir} onSort={toggleSort} className="text-right" />
                <TableHead>Cash-out</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="py-10 text-center text-muted-foreground">
                    No orders match these filters.
                  </TableCell>
                </TableRow>
              ) : (
                sorted.map((order) => (
                  <TableRow key={order.orderNumber}>
                    <TableCell className="font-medium">{order.orderNumber}</TableCell>
                    <TableCell className="max-w-[180px] truncate" title={order.customerName}>
                      {order.customerName}
                    </TableCell>
                    <TableCell
                      className="max-w-[220px] truncate text-muted-foreground"
                      title={order.items.join(', ')}
                    >
                      {order.items.length === 0
                        ? '—'
                        : order.items.length === 1
                          ? order.items[0]
                          : `${order.items[0]} +${order.items.length - 1}`}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatAmount(order.orderTotal)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={order.reconStatus} />
                        {order.hasCODMismatch && (
                          <AlertTriangle
                            className="h-4 w-4 shrink-0 text-amber-600"
                            aria-label="COD mismatch"
                          />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {order.trackingNumber ?? '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {order.deliveryAttempts ?? '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatAmount(order.codAmount)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-red-600">
                      {order.totalFees == null ? '—' : formatAmount(order.totalFees)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right tabular-nums',
                        (order.netValue ?? 0) < 0 ? 'text-red-600' : 'text-green-700',
                      )}
                    >
                      {order.netValue == null ? '—' : formatAmount(order.netValue)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {order.cashoutId ?? <span className="text-muted-foreground">Not settled</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => setSelected(order)}>
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <OrderDetailModal order={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div className="w-[180px]">
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function SortableHead({
  label,
  sortKey,
  active,
  dir,
  onSort,
  className,
}: {
  label: string
  sortKey: SortKey
  active: SortKey
  dir: SortDir
  onSort: (key: SortKey) => void
  className?: string
}) {
  const isActive = active === sortKey
  const Icon = !isActive ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex items-center gap-1 uppercase tracking-wide hover:text-foreground',
          isActive && 'text-foreground',
        )}
      >
        {label}
        <Icon className="h-3 w-3" />
      </button>
    </TableHead>
  )
}
