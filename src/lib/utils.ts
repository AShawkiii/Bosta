/**
 * Excel stores dates as a serial number of days since 1899-12-30 (25569 days
 * before the Unix epoch, which already accounts for Excel's 1900 leap-year bug).
 */
export function excelDateToJS(serial: number): Date {
  return new Date(Math.round((serial - 25569) * 86400 * 1000))
}

/**
 * Normalises the many shapes a date can arrive in from an xlsx export: a real
 * Date (when SheetJS applies cellDates), an Excel serial number, or a string.
 */
export function toDate(value: unknown): Date | null {
  if (value == null || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null
    const d = excelDateToJS(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const raw = String(value).trim()
  if (!raw) return null
  // A numeric string is still an Excel serial.
  if (/^\d+(\.\d+)?$/.test(raw)) return excelDateToJS(Number(raw))
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** Parses a cell that should hold money/count, tolerating "1,234.50 EGP" and blanks. */
export function toNumber(value: unknown): number | null {
  if (value == null || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const cleaned = String(value).replace(/[^0-9.,\-]/g, '').replace(/,/g, '')
  if (!cleaned || cleaned === '-' || cleaned === '.') return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

export function toNumberOr(value: unknown, fallback: number): number {
  const n = toNumber(value)
  return n == null ? fallback : n
}

export function toStringOrNull(value: unknown): string | null {
  if (value == null) return null
  const s = String(value).trim()
  return s === '' ? null : s
}

const currencyFormatter = new Intl.NumberFormat('en-EG', {
  style: 'currency',
  currency: 'EGP',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

export function formatEGP(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—'
  return currencyFormatter.format(value)
}

const compactFormatter = new Intl.NumberFormat('en-EG', {
  maximumFractionDigits: 0,
})

/** Amounts for the dashboard cards, where the "EGP" label is shown separately. */
export function formatAmount(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—'
  return compactFormatter.format(value)
}

export function formatNumber(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—'
  return new Intl.NumberFormat('en-EG').format(value)
}

export function formatDate(value: Date | null | undefined): string {
  if (!value) return '—'
  return value.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatPercent(part: number, whole: number): string {
  if (!whole) return '0.0%'
  return `${((part / whole) * 100).toFixed(1)}%`
}

/** Order references are compared as trimmed strings, case-insensitively. */
export function normalizeRef(value: unknown): string {
  if (value == null) return ''
  return String(value).trim().toLowerCase()
}
