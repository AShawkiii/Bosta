import { useCallback, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, Play, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { parseShopifyFile } from '@/lib/parseShopify'
import { parseBostaFile } from '@/lib/parseBosta'
import { parseCashCycleFile } from '@/lib/parseCashCycle'
import { reconcile } from '@/lib/reconcile'
import { formatNumber } from '@/lib/utils'
import type { BostaOrder, CashCycleRecord, ParsedFile, ReconciliationResult, ShopifyOrder } from '@/types'

type SlotKey = 'shopify' | 'bosta' | 'cash'

interface SlotState {
  file: File | null
  parsed: ParsedFile<unknown> | null
  error: string | null
  loading: boolean
}

const emptySlot: SlotState = { file: null, parsed: null, error: null, loading: false }

const SLOTS: { key: SlotKey; title: string; subtitle: string; expected: string }[] = [
  {
    key: 'shopify',
    title: 'Shopify Orders',
    subtitle: 'Shopify_Orders.xlsx',
    expected: 'One row per line item — grouped by order number.',
  },
  {
    key: 'bosta',
    title: 'Bosta Orders',
    subtitle: 'Bosta_Orders.xlsx',
    expected: 'Tracking numbers, delivery states and COD amounts.',
  },
  {
    key: 'cash',
    title: 'Bosta Cash Cycle',
    subtitle: 'Bosta_Cash_Cycle.xlsx',
    expected: 'Fees, net value and cash-out cycles.',
  },
]

interface Props {
  onResult: (result: ReconciliationResult) => void
  hasResult: boolean
}

export default function UploadTab({ onResult, hasResult }: Props) {
  const [slots, setSlots] = useState<Record<SlotKey, SlotState>>({
    shopify: emptySlot,
    bosta: emptySlot,
    cash: emptySlot,
  })
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)

  const handleFile = useCallback(async (key: SlotKey, file: File) => {
    setSlots((prev) => ({ ...prev, [key]: { file, parsed: null, error: null, loading: true } }))
    try {
      const parsed =
        key === 'shopify'
          ? await parseShopifyFile(file)
          : key === 'bosta'
            ? await parseBostaFile(file)
            : await parseCashCycleFile(file)
      setSlots((prev) => ({
        ...prev,
        [key]: { file, parsed: parsed as ParsedFile<unknown>, error: null, loading: false },
      }))
    } catch (err) {
      setSlots((prev) => ({
        ...prev,
        [key]: {
          file,
          parsed: null,
          error: err instanceof Error ? err.message : 'Could not read this file.',
          loading: false,
        },
      }))
    }
  }, [])

  const allLoaded = SLOTS.every(({ key }) => slots[key].parsed !== null)

  async function runReconciliation() {
    if (!allLoaded) return
    setRunning(true)
    setRunError(null)
    try {
      // Yield a frame so the spinner paints before the (synchronous) join runs.
      await new Promise((resolve) => setTimeout(resolve, 0))
      const result = reconcile(
        (slots.shopify.parsed as ParsedFile<ShopifyOrder>).records,
        (slots.bosta.parsed as ParsedFile<BostaOrder>).records,
        (slots.cash.parsed as ParsedFile<CashCycleRecord>).records,
      )
      onResult(result)
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Reconciliation failed.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Upload files to start reconciliation</CardTitle>
          <CardDescription>
            Drop the three exports below. Files are read locally with SheetJS — no data leaves this
            browser tab.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            {SLOTS.map((slot) => (
              <DropZone
                key={slot.key}
                title={slot.title}
                subtitle={slot.subtitle}
                expected={slot.expected}
                state={slots[slot.key]}
                onFile={(file) => handleFile(slot.key, file)}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={runReconciliation} disabled={!allLoaded || running} size="lg">
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {running ? 'Reconciling…' : 'Run Reconciliation'}
            </Button>
            {!allLoaded && (
              <span className="text-sm text-muted-foreground">
                Upload all three files to continue.
              </span>
            )}
            {hasResult && !running && (
              <span className="flex items-center gap-1.5 text-sm text-green-700">
                <CheckCircle2 className="h-4 w-4" /> Report ready — see the Dashboard tab.
              </span>
            )}
          </div>

          {runError && (
            <p className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" /> {runError}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

interface DropZoneProps {
  title: string
  subtitle: string
  expected: string
  state: SlotState
  onFile: (file: File) => void
}

function DropZone({ title, subtitle, expected, state, onFile }: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const loaded = state.parsed !== null

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        const file = e.dataTransfer.files?.[0]
        if (file) onFile(file)
      }}
      className={cn(
        'flex flex-col rounded-lg border-2 border-dashed p-4 transition-colors',
        dragging && 'border-primary bg-primary/5',
        loaded && !dragging && 'border-green-300 bg-green-50/50',
        !loaded && !dragging && 'border-slate-200 bg-slate-50/50',
        state.error && 'border-destructive bg-destructive/5',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="rounded-md bg-white p-2 shadow-sm">
          {state.loading ? (
            <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
          ) : loaded ? (
            <CheckCircle2 className="h-5 w-5 text-green-600" />
          ) : (
            <FileSpreadsheet className="h-5 w-5 text-slate-500" />
          )}
        </div>
        <div className="min-w-0">
          <p className="font-medium leading-tight">{title}</p>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">{expected}</p>

      <div className="mt-3 min-h-[3rem] text-xs">
        {state.error ? (
          <p className="flex items-start gap-1.5 text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {state.error}
          </p>
        ) : loaded ? (
          <div className="space-y-1">
            <p className="truncate font-medium text-slate-700" title={state.parsed!.fileName}>
              {state.parsed!.fileName}
            </p>
            <p className="text-muted-foreground">
              {formatNumber(state.parsed!.rowCount)} rows ·{' '}
              {formatNumber(state.parsed!.records.length)} records
            </p>
            {state.parsed!.missingColumns.length > 0 && (
              <p className="flex items-start gap-1.5 text-amber-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Missing columns: {state.parsed!.missingColumns.join(', ')}
              </p>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground">No file selected yet.</p>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
          // Allow re-selecting the same file after a failed parse.
          e.target.value = ''
        }}
      />
      <Button
        variant={loaded ? 'outline' : 'secondary'}
        size="sm"
        className="mt-3"
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-4 w-4" />
        {loaded ? 'Replace file' : 'Choose file'}
      </Button>
    </div>
  )
}
