import type { BostaOrder, ParsedFile } from '@/types'
import { RowReader, readSheetRows, type SheetRow } from './sheet'
import { toDate, toNumber, toStringOrNull } from './utils'

const REQUIRED_COLUMNS = ['Tracking Number', 'Business Reference Number', 'Delivery State']

export function mapBostaRows(rows: SheetRow[]): BostaOrder[] {
  const reader = RowReader.fromRows(rows)
  const orders: BostaOrder[] = []

  for (const row of rows) {
    const trackingNumber = toStringOrNull(reader.get(row, 'Tracking Number'))
    const orderReference = toStringOrNull(
      reader.get(row, 'Business Reference Number', 'Business Reference'),
    )
    // A row with neither a tracking number nor a reference is padding.
    if (!trackingNumber && !orderReference) continue

    orders.push({
      trackingNumber: trackingNumber ?? '',
      type: toStringOrNull(reader.get(row, 'Type')) ?? '',
      orderReference: orderReference ?? '',
      deliveryState: toStringOrNull(reader.get(row, 'Delivery State')) ?? '',
      consigneeName: toStringOrNull(reader.get(row, 'Consignee Name')),
      consigneePhone: toStringOrNull(reader.get(row, 'Consignee phone')),
      dropOffCity: toStringOrNull(reader.get(row, 'DropOff City')),
      codAmount: toNumber(reader.get(row, 'Cod Amount')),
      deliveryAttempts: toNumber(reader.get(row, 'Number Of attempts')),
      exceptionReason: toStringOrNull(reader.get(row, 'Latest Exception Reason')),
      description: toStringOrNull(reader.get(row, 'Description')),
      createdAt: toDate(reader.get(row, 'Created At')),
      deliveredAt: toDate(reader.get(row, 'Delivered at')),
    })
  }

  return orders
}

export async function parseBostaFile(file: File): Promise<ParsedFile<BostaOrder>> {
  const rows = await readSheetRows(file)
  const reader = RowReader.fromRows(rows)
  return {
    fileName: file.name,
    rowCount: rows.length,
    records: mapBostaRows(rows),
    missingColumns: reader.missing(REQUIRED_COLUMNS),
  }
}
