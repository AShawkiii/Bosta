import type { CashCycleRecord, ParsedFile } from '@/types'
import { RowReader, readSheetRows, type SheetRow } from './sheet'
import { toDate, toNumber, toNumberOr, toStringOrNull } from './utils'

const REQUIRED_COLUMNS = ['Order Reference', 'Total Fees', 'Net Value']

export function mapCashCycleRows(rows: SheetRow[]): CashCycleRecord[] {
  const reader = RowReader.fromRows(rows)
  const records: CashCycleRecord[] = []

  for (const row of rows) {
    const orderReference = toStringOrNull(reader.get(row, 'Order Reference'))
    const orderId = toStringOrNull(reader.get(row, 'Order Id'))
    if (!orderReference && !orderId) continue

    const cod = toNumberOr(reader.get(row, 'COD'), 0)
    const totalFees = toNumberOr(reader.get(row, 'Total Fees'), 0)
    const netValue = toNumber(reader.get(row, 'Net Value'))

    records.push({
      orderReference: orderReference ?? '',
      orderId,
      orderType: toStringOrNull(reader.get(row, 'Order Type')),
      orderStatus: toStringOrNull(reader.get(row, 'Order Status')),
      customerName: toStringOrNull(reader.get(row, 'Customer Name')),
      cod,
      onlinePaymentAmount: toNumberOr(reader.get(row, 'Online Payment Amount'), 0),
      shippingFees: toNumberOr(reader.get(row, 'Shipping Fees'), 0),
      insuranceFees: toNumberOr(reader.get(row, 'Insurance Fees'), 0),
      collectionFees: toNumberOr(reader.get(row, 'Collection Fees'), 0),
      vat: toNumberOr(reader.get(row, 'VAT'), 0),
      totalFees,
      // Net Value is normally supplied; derive it when the column is blank.
      netValue: netValue == null ? cod - totalFees : netValue,
      paymentStatus: toStringOrNull(reader.get(row, 'Payment Status')),
      cashoutId: toStringOrNull(reader.get(row, 'Cash-out ID', 'Cashout ID')),
      completedAt: toDate(reader.get(row, 'Completed At')),
      confirmedAt: toDate(reader.get(row, 'Confirmed At')),
    })
  }

  return records
}

export async function parseCashCycleFile(file: File): Promise<ParsedFile<CashCycleRecord>> {
  const rows = await readSheetRows(file)
  const reader = RowReader.fromRows(rows)
  return {
    fileName: file.name,
    rowCount: rows.length,
    records: mapCashCycleRows(rows),
    missingColumns: reader.missing(REQUIRED_COLUMNS),
  }
}
