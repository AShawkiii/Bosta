import type {
  BostaOrder,
  CashCycleRecord,
  CashoutGroup,
  ReconStatus,
  ReconSummary,
  ReconciledOrder,
  ReconciliationResult,
  ShopifyOrder,
} from '@/types'
import { normalizeRef } from './utils'

/** Difference (EGP) between Shopify total and Bosta COD tolerated before flagging. */
export const COD_MISMATCH_TOLERANCE = 10

/** Delivery attempts at or above this count are treated as an exception. */
export const HIGH_ATTEMPT_THRESHOLD = 3

const DELIVERY_STATE_MAP: Record<string, ReconStatus> = {
  delivered: 'delivered',
  'returned to origin': 'returned',
  returned: 'returned',
  'received at warehouse': 'in_progress',
  'route assigned': 'in_progress',
  'ready to dispatch': 'in_progress',
  created: 'in_progress',
  'exchanged & returned': 'exchange',
  'rejected return (waiting business action) - received at warehouse':
    'exception',
}

/** Delivery states that will not change again, so settlement is expected. */
const TERMINAL_STATUSES: ReconStatus[] = ['delivered', 'returned', 'exchange']

function normalizeState(state: string | null): string {
  return (state ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Maps a raw Bosta delivery state onto a status, falling back on keywords. */
export function deliveryStateToStatus(state: string | null): ReconStatus {
  const key = normalizeState(state)
  if (!key) return 'in_progress'
  const mapped = DELIVERY_STATE_MAP[key]
  if (mapped) return mapped
  // Bosta adds new state strings over time; degrade gracefully rather than
  // dropping the order out of the report.
  if (key.includes('rejected')) return 'exception'
  if (key.includes('exchange')) return 'exchange'
  if (key.includes('return')) return 'returned'
  if (key.includes('delivered')) return 'delivered'
  return 'in_progress'
}

function isReturnLeg(record: BostaOrder): boolean {
  const type = record.type.trim().toUpperCase()
  return type.includes('RTO') || type.includes('RETURN')
}

function recordTime(record: BostaOrder): number {
  return record.deliveredAt?.getTime() ?? record.createdAt?.getTime() ?? 0
}

/**
 * One Shopify order can produce several Bosta shipments (the original SEND plus
 * an RTO or exchange leg). Prefer a delivered outbound shipment, since that is
 * the leg that actually settles; otherwise take the most recent leg, which
 * carries the current state of the parcel.
 */
export function pickPrimaryBostaRecord(records: BostaOrder[]): BostaOrder | null {
  if (records.length === 0) return null
  if (records.length === 1) return records[0]

  const deliveredOutbound = records
    .filter((r) => !isReturnLeg(r) && deliveryStateToStatus(r.deliveryState) === 'delivered')
    .sort((a, b) => recordTime(b) - recordTime(a))
  if (deliveredOutbound.length > 0) return deliveredOutbound[0]

  return [...records].sort((a, b) => {
    const byTime = recordTime(b) - recordTime(a)
    if (byTime !== 0) return byTime
    // Same timestamp: the return leg is the more recent truth.
    return Number(isReturnLeg(b)) - Number(isReturnLeg(a))
  })[0]
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    if (!k) continue
    const bucket = map.get(k)
    if (bucket) bucket.push(item)
    else map.set(k, [item])
  }
  return map
}

function sum(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0)
}

function buildOrder(
  shopify: ShopifyOrder,
  bostaRecords: BostaOrder[],
  cashRecords: CashCycleRecord[],
): ReconciledOrder {
  const primary = pickPrimaryBostaRecord(bostaRecords)
  const attempts = primary?.deliveryAttempts ?? null

  let deliveryStatus: ReconStatus
  if (!primary) {
    deliveryStatus = 'not_shipped'
  } else {
    const fromState = deliveryStateToStatus(primary.deliveryState)
    // Repeated failed attempts need attention even when Bosta still calls the
    // parcel in-progress.
    deliveryStatus =
      fromState !== 'delivered' && attempts != null && attempts >= HIGH_ATTEMPT_THRESHOLD
        ? 'exception'
        : fromState
  }

  const isSettled = cashRecords.length > 0
  const reconStatus: ReconStatus =
    !isSettled && TERMINAL_STATUSES.includes(deliveryStatus) ? 'fees_pending' : deliveryStatus

  // The COD to reconcile against is what Bosta was asked to collect on the way
  // out; a return leg carries 0 and would otherwise read as a mismatch.
  const codRecord =
    primary && !isReturnLeg(primary)
      ? primary
      : (bostaRecords.find((r) => !isReturnLeg(r)) ?? primary)
  const codAmount = codRecord?.codAmount ?? null
  const codDifference = codAmount == null ? 0 : codAmount - shopify.total
  const hasCODMismatch = codAmount != null && Math.abs(codDifference) > COD_MISMATCH_TOLERANCE

  // A settled order may have several cash-cycle rows (send + exchange legs);
  // the fees add up and the last cash-out cycle is the one that paid it out.
  const latestCash = isSettled
    ? [...cashRecords].sort(
        (a, b) =>
          (a.completedAt?.getTime() ?? a.confirmedAt?.getTime() ?? 0) -
          (b.completedAt?.getTime() ?? b.confirmedAt?.getTime() ?? 0),
      )[cashRecords.length - 1]
    : null

  return {
    orderNumber: shopify.orderNumber,
    customerName: shopify.customerName,
    orderTotal: shopify.total,
    financialStatus: shopify.financialStatus,
    fulfillmentStatus: shopify.fulfillmentStatus,
    createdAt: shopify.createdAt,
    items: shopify.items,

    trackingNumber: primary?.trackingNumber ?? null,
    bostaType: primary?.type ?? null,
    deliveryState: primary?.deliveryState ?? null,
    deliveryAttempts: attempts,
    codAmount,
    codSourceTracking: codRecord?.trackingNumber ?? null,
    exceptionReason: primary?.exceptionReason ?? null,
    city: primary?.dropOffCity ?? shopify.shippingCity ?? null,
    deliveredAt: primary?.deliveredAt ?? null,
    bostaRecords,

    shippingFees: isSettled ? sum(cashRecords.map((r) => r.shippingFees)) : null,
    insuranceFees: isSettled ? sum(cashRecords.map((r) => r.insuranceFees)) : null,
    collectionFees: isSettled ? sum(cashRecords.map((r) => r.collectionFees)) : null,
    vat: isSettled ? sum(cashRecords.map((r) => r.vat)) : null,
    totalFees: isSettled ? sum(cashRecords.map((r) => r.totalFees)) : null,
    netValue: isSettled ? sum(cashRecords.map((r) => r.netValue)) : null,
    codCollected: isSettled ? sum(cashRecords.map((r) => r.cod)) : null,
    paymentStatus: latestCash?.paymentStatus ?? null,
    cashoutId: latestCash?.cashoutId ?? null,
    cashCycleRecords: cashRecords,

    reconStatus,
    deliveryStatus,
    isSettled,
    hasCODMismatch,
    codDifference,
  }
}

function emptyStatusCounts(): Record<ReconStatus, number> {
  return {
    delivered: 0,
    returned: 0,
    in_progress: 0,
    exchange: 0,
    exception: 0,
    not_shipped: 0,
    fees_pending: 0,
  }
}

function buildSummary(orders: ReconciledOrder[]): ReconSummary {
  const statusCounts = emptyStatusCounts()
  const deliveryCounts = emptyStatusCounts()
  const cities = new Map<string, number>()

  let totalOrderValue = 0
  let totalCodCollected = 0
  let totalFees = 0
  let totalNetValue = 0
  let codMismatchCount = 0
  let highAttemptCount = 0
  let unsettledCount = 0

  for (const order of orders) {
    statusCounts[order.reconStatus] += 1
    deliveryCounts[order.deliveryStatus] += 1
    totalOrderValue += order.orderTotal
    totalCodCollected += order.codCollected ?? 0
    totalFees += order.totalFees ?? 0
    totalNetValue += order.netValue ?? 0
    if (order.hasCODMismatch) codMismatchCount += 1
    if ((order.deliveryAttempts ?? 0) >= HIGH_ATTEMPT_THRESHOLD) highAttemptCount += 1
    if (!order.isSettled && order.deliveryStatus !== 'not_shipped') unsettledCount += 1

    const city = order.city?.trim()
    if (city) cities.set(city, (cities.get(city) ?? 0) + 1)
  }

  const cityCounts = [...cities.entries()]
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city))

  return {
    totalOrders: orders.length,
    statusCounts,
    deliveryCounts,
    totalOrderValue,
    totalCodCollected,
    totalFees,
    totalNetValue,
    codMismatchCount,
    notShippedCount: deliveryCounts.not_shipped,
    highAttemptCount,
    unsettledCount,
    cityCounts,
  }
}

/**
 * Joins the three exports on the Shopify order number: Bosta's "Business
 * Reference Number" and the cash cycle's "Order Reference" both carry it.
 */
export function reconcile(
  shopifyOrders: ShopifyOrder[],
  bostaOrders: BostaOrder[],
  cashCycleRecords: CashCycleRecord[],
): ReconciliationResult {
  const bostaByRef = groupBy(bostaOrders, (r) => normalizeRef(r.orderReference))
  const cashByRef = groupBy(cashCycleRecords, (r) => normalizeRef(r.orderReference))

  const matchedBostaRefs = new Set<string>()
  const matchedCashRefs = new Set<string>()

  const orders = shopifyOrders.map((shopify) => {
    const ref = normalizeRef(shopify.orderNumber)
    const bostaMatches = bostaByRef.get(ref) ?? []
    const cashMatches = cashByRef.get(ref) ?? []
    if (bostaMatches.length) matchedBostaRefs.add(ref)
    if (cashMatches.length) matchedCashRefs.add(ref)
    return buildOrder(shopify, bostaMatches, cashMatches)
  })

  orders.sort((a, b) => {
    const byDate = (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
    if (byDate !== 0) return byDate
    return a.orderNumber.localeCompare(b.orderNumber, undefined, { numeric: true })
  })

  return {
    orders,
    orphanBostaOrders: bostaOrders.filter(
      (r) => !matchedBostaRefs.has(normalizeRef(r.orderReference)),
    ),
    orphanCashCycleRecords: cashCycleRecords.filter(
      (r) => !matchedCashRefs.has(normalizeRef(r.orderReference)),
    ),
    summary: buildSummary(orders),
  }
}

/** Groups reconciled orders by settlement cycle, with unsettled orders last. */
export function buildCashoutGroups(orders: ReconciledOrder[]): CashoutGroup[] {
  const byCashout = new Map<string, ReconciledOrder[]>()
  const unsettled: ReconciledOrder[] = []

  for (const order of orders) {
    if (!order.isSettled) {
      // Orders never handed to Bosta are a Shopify-side problem, not a
      // settlement one.
      if (order.deliveryStatus !== 'not_shipped') unsettled.push(order)
      continue
    }
    const id = order.cashoutId ?? '__no_cashout_id__'
    const bucket = byCashout.get(id)
    if (bucket) bucket.push(order)
    else byCashout.set(id, [order])
  }

  const groups: CashoutGroup[] = [...byCashout.entries()].map(([id, groupOrders]) => {
    const settled = id !== '__no_cashout_id__'
    return {
      cashoutId: settled ? id : null,
      label: settled ? id : 'Awaiting cash-out ID',
      orders: groupOrders,
      orderCount: groupOrders.length,
      deliveredCount: groupOrders.filter((o) => o.deliveryStatus === 'delivered').length,
      returnedCount: groupOrders.filter((o) => o.deliveryStatus === 'returned').length,
      deliveredCod: sum(
        groupOrders.filter((o) => o.deliveryStatus === 'delivered').map((o) => o.codCollected ?? 0),
      ),
      totalCod: sum(groupOrders.map((o) => o.codCollected ?? 0)),
      totalFees: sum(groupOrders.map((o) => o.totalFees ?? 0)),
      netValue: sum(groupOrders.map((o) => o.netValue ?? 0)),
      allPaid: groupOrders.every((o) => (o.paymentStatus ?? '').toLowerCase() === 'paid'),
      anyPaid: groupOrders.some((o) => (o.paymentStatus ?? '').toLowerCase() === 'paid'),
    }
  })

  groups.sort((a, b) => b.orderCount - a.orderCount || a.label.localeCompare(b.label))

  if (unsettled.length > 0) {
    groups.push({
      cashoutId: null,
      label: 'Not Yet Settled',
      orders: unsettled,
      orderCount: unsettled.length,
      deliveredCount: unsettled.filter((o) => o.deliveryStatus === 'delivered').length,
      returnedCount: unsettled.filter((o) => o.deliveryStatus === 'returned').length,
      deliveredCod: 0,
      totalCod: 0,
      totalFees: 0,
      netValue: 0,
      allPaid: false,
      anyPaid: false,
    })
  }

  return groups
}
