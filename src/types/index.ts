/** Statuses a reconciled order can land in, derived from the Bosta delivery state. */
export type ReconStatus =
  | 'delivered'
  | 'returned'
  | 'in_progress'
  | 'exchange'
  | 'exception'
  | 'not_shipped'
  | 'fees_pending'

export type StatusColor =
  | 'green'
  | 'red'
  | 'blue'
  | 'amber'
  | 'orange'
  | 'gray'
  | 'purple'

export interface StatusMeta {
  label: string
  color: StatusColor
  icon: string
}

export const statusConfig: Record<ReconStatus, StatusMeta> = {
  delivered: { label: 'Delivered', color: 'green', icon: '✅' },
  returned: { label: 'Returned', color: 'red', icon: '❌' },
  in_progress: { label: 'In Progress', color: 'blue', icon: '🔄' },
  exchange: { label: 'Exchange', color: 'amber', icon: '🔁' },
  exception: { label: 'Exception', color: 'orange', icon: '⚠️' },
  not_shipped: { label: 'Not Shipped', color: 'gray', icon: '📦' },
  fees_pending: { label: 'Fees Pending', color: 'purple', icon: '⏳' },
}

/** One Shopify order, after the per-line-item rows have been grouped by order name. */
export interface ShopifyOrder {
  orderNumber: string
  email: string | null
  total: number
  subtotal: number | null
  shipping: number | null
  financialStatus: string
  fulfillmentStatus: string
  customerName: string
  shippingCity: string | null
  paymentMethod: string | null
  createdAt: Date | null
  cancelledAt: Date | null
  refundedAmount: number
  items: string[]
  lineItemCount: number
}

/** One row of the Bosta orders export. */
export interface BostaOrder {
  trackingNumber: string
  type: string
  orderReference: string
  deliveryState: string
  consigneeName: string | null
  consigneePhone: string | null
  dropOffCity: string | null
  codAmount: number | null
  deliveryAttempts: number | null
  exceptionReason: string | null
  description: string | null
  createdAt: Date | null
  deliveredAt: Date | null
}

/** One row of the Bosta cash cycle (settlement) export. */
export interface CashCycleRecord {
  orderReference: string
  orderId: string | null
  orderType: string | null
  orderStatus: string | null
  customerName: string | null
  cod: number
  onlinePaymentAmount: number
  shippingFees: number
  insuranceFees: number
  collectionFees: number
  vat: number
  totalFees: number
  netValue: number
  paymentStatus: string | null
  cashoutId: string | null
  completedAt: Date | null
  confirmedAt: Date | null
}

/** A Shopify order joined against its Bosta shipment and settlement record. */
export interface ReconciledOrder {
  // Shopify
  orderNumber: string
  customerName: string
  orderTotal: number
  financialStatus: string
  fulfillmentStatus: string
  createdAt: Date | null
  items: string[]

  // Bosta orders
  trackingNumber: string | null
  bostaType: string | null
  deliveryState: string | null
  deliveryAttempts: number | null
  codAmount: number | null
  /** Tracking number of the shipment `codAmount` was read from. */
  codSourceTracking: string | null
  exceptionReason: string | null
  city: string | null
  deliveredAt: Date | null
  /** Every Bosta shipment matched to this order (SEND, RTO, exchange legs, ...). */
  bostaRecords: BostaOrder[]

  // Cash cycle
  shippingFees: number | null
  insuranceFees: number | null
  collectionFees: number | null
  vat: number | null
  totalFees: number | null
  netValue: number | null
  codCollected: number | null
  paymentStatus: string | null
  cashoutId: string | null
  cashCycleRecords: CashCycleRecord[]

  // Derived
  /** Status implied by the Bosta delivery state alone. */
  deliveryStatus: ReconStatus
  /** Delivery status, overlaid with `fees_pending` when settlement is missing. */
  reconStatus: ReconStatus
  isSettled: boolean
  hasCODMismatch: boolean
  /** Bosta COD minus Shopify total; positive means Bosta collected more. */
  codDifference: number
}

export interface ParsedFile<T> {
  fileName: string
  rowCount: number
  records: T[]
  /** Column headers that the parser expected but did not find. */
  missingColumns: string[]
}

export interface ReconciliationResult {
  orders: ReconciledOrder[]
  /** Bosta shipments whose reference matched no Shopify order. */
  orphanBostaOrders: BostaOrder[]
  /** Cash cycle rows whose reference matched no Shopify order. */
  orphanCashCycleRecords: CashCycleRecord[]
  summary: ReconSummary
}

export interface ReconSummary {
  totalOrders: number
  statusCounts: Record<ReconStatus, number>
  deliveryCounts: Record<ReconStatus, number>
  totalOrderValue: number
  totalCodCollected: number
  totalFees: number
  totalNetValue: number
  codMismatchCount: number
  notShippedCount: number
  highAttemptCount: number
  unsettledCount: number
  cityCounts: { city: string; count: number }[]
}

export interface CashoutGroup {
  cashoutId: string | null
  label: string
  orders: ReconciledOrder[]
  orderCount: number
  deliveredCount: number
  returnedCount: number
  deliveredCod: number
  totalCod: number
  totalFees: number
  netValue: number
  allPaid: boolean
  anyPaid: boolean
}
