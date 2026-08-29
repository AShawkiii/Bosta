import type { ParsedFile, ShopifyOrder } from '@/types'
import { RowReader, readSheetRows, type SheetRow } from './sheet'
import { toDate, toNumber, toNumberOr, toStringOrNull } from './utils'

const REQUIRED_COLUMNS = ['Name', 'Total', 'Financial Status', 'Lineitem name']

/**
 * A Shopify export has one row per line item, so rows are grouped by order
 * `Name`. Order-level fields (Total, statuses, customer) only appear on the
 * first row of each group; every row contributes its line item.
 */
export function groupShopifyRows(rows: SheetRow[]): ShopifyOrder[] {
  const reader = RowReader.fromRows(rows)
  const byOrder = new Map<string, ShopifyOrder>()

  for (const row of rows) {
    const orderNumber = toStringOrNull(reader.get(row, 'Name'))
    if (!orderNumber) continue

    let order = byOrder.get(orderNumber)
    if (!order) {
      order = {
        orderNumber,
        email: toStringOrNull(reader.get(row, 'Email')),
        total: toNumberOr(reader.get(row, 'Total'), 0),
        subtotal: toNumber(reader.get(row, 'Subtotal')),
        shipping: toNumber(reader.get(row, 'Shipping')),
        financialStatus: toStringOrNull(reader.get(row, 'Financial Status')) ?? 'unknown',
        fulfillmentStatus:
          toStringOrNull(reader.get(row, 'Fulfillment Status')) ?? 'unfulfilled',
        customerName:
          toStringOrNull(reader.get(row, 'Billing Name')) ??
          toStringOrNull(reader.get(row, 'Shipping Name')) ??
          '—',
        shippingCity: toStringOrNull(reader.get(row, 'Shipping City')),
        paymentMethod: toStringOrNull(reader.get(row, 'Payment Method')),
        createdAt: toDate(reader.get(row, 'Created at')),
        cancelledAt: toDate(reader.get(row, 'Cancelled at')),
        refundedAmount: toNumberOr(reader.get(row, 'Refunded Amount'), 0),
        items: [],
        lineItemCount: 0,
      }
      byOrder.set(orderNumber, order)
    } else {
      // Order-level fields land on the first row, but a partial export can put
      // them on a later row instead — fill in anything still missing.
      if (!order.total) order.total = toNumberOr(reader.get(row, 'Total'), 0)
      if (order.customerName === '—') {
        order.customerName = toStringOrNull(reader.get(row, 'Billing Name')) ?? '—'
      }
      if (!order.shippingCity) {
        order.shippingCity = toStringOrNull(reader.get(row, 'Shipping City'))
      }
      if (!order.createdAt) order.createdAt = toDate(reader.get(row, 'Created at'))
      if (!order.cancelledAt) order.cancelledAt = toDate(reader.get(row, 'Cancelled at'))
    }

    const itemName = toStringOrNull(reader.get(row, 'Lineitem name'))
    if (itemName) {
      const qty = toNumber(reader.get(row, 'Lineitem quantity'))
      order.items.push(qty && qty !== 1 ? `${itemName} x${qty}` : itemName)
      order.lineItemCount += qty ?? 1
    }
  }

  return [...byOrder.values()]
}

export async function parseShopifyFile(file: File): Promise<ParsedFile<ShopifyOrder>> {
  const rows = await readSheetRows(file)
  const reader = RowReader.fromRows(rows)
  return {
    fileName: file.name,
    rowCount: rows.length,
    records: groupShopifyRows(rows),
    missingColumns: reader.missing(REQUIRED_COLUMNS),
  }
}
