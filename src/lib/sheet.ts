import * as XLSX from 'xlsx'

export type SheetRow = Record<string, unknown>

/** Reads the first sheet of an xlsx/csv file into plain objects keyed by header. */
export async function readSheetRows(file: File): Promise<SheetRow[]> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return []
  const sheet = workbook.Sheets[sheetName]
  return XLSX.utils.sheet_to_json<SheetRow>(sheet, { defval: null, raw: true })
}

function canonical(key: string): string {
  return key.replace(/[\s_\-.]+/g, '').toLowerCase()
}

/**
 * Exports vary in header casing and stray whitespace ("Cod Amount" vs
 * "COD amount"), so columns are resolved through a normalised lookup built once
 * per file rather than by exact key.
 */
export class RowReader {
  private readonly keyMap: Map<string, string>
  readonly headers: string[]

  constructor(headers: string[]) {
    this.headers = headers
    this.keyMap = new Map()
    for (const header of headers) {
      const key = canonical(header)
      if (!this.keyMap.has(key)) this.keyMap.set(key, header)
    }
  }

  static fromRows(rows: SheetRow[]): RowReader {
    const headers: string[] = []
    const seen = new Set<string>()
    // Sample a handful of rows: sheet_to_json omits keys for empty leading cells.
    for (const row of rows.slice(0, 50)) {
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key)
          headers.push(key)
        }
      }
    }
    return new RowReader(headers)
  }

  /** Returns the first of `names` that exists in the sheet, or null. */
  resolve(...names: string[]): string | null {
    for (const name of names) {
      const match = this.keyMap.get(canonical(name))
      if (match) return match
    }
    return null
  }

  has(...names: string[]): boolean {
    return this.resolve(...names) !== null
  }

  get(row: SheetRow, ...names: string[]): unknown {
    const key = this.resolve(...names)
    return key == null ? null : row[key]
  }

  /** Of the given headers, the ones this sheet does not have. */
  missing(names: string[]): string[] {
    return names.filter((name) => !this.has(name))
  }
}
