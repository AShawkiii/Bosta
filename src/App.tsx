import { useMemo, useState } from 'react'
import { BarChart3, PackageSearch, RefreshCw, Upload, Wallet } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import UploadTab from '@/components/UploadTab'
import DashboardTab from '@/components/DashboardTab'
import OrdersTable from '@/components/OrdersTable'
import CashoutTab from '@/components/CashoutTab'
import { buildCashoutGroups } from '@/lib/reconcile'
import type { ReconciliationResult } from '@/types'

export default function App() {
  const [result, setResult] = useState<ReconciliationResult | null>(null)
  const [tab, setTab] = useState('upload')

  const cashoutGroups = useMemo(
    () => (result ? buildCashoutGroups(result.orders) : []),
    [result],
  )

  function handleResult(next: ReconciliationResult) {
    setResult(next)
    setTab('dashboard')
  }

  const ready = result !== null

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-6 py-4">
          <RefreshCw className="h-6 w-6 text-slate-700" />
          <h1 className="text-xl font-semibold tracking-tight">Bosta Reconciliation</h1>
          {ready && (
            <Badge variant="secondary" className="ml-1">
              {result.summary.totalOrders} orders reconciled
            </Badge>
          )}
          <span className="ml-auto text-xs text-muted-foreground">
            All processing happens in your browser — nothing is uploaded.
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-6 py-6">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="upload">
              <Upload className="h-4 w-4" /> Upload
            </TabsTrigger>
            <TabsTrigger value="dashboard" disabled={!ready}>
              <BarChart3 className="h-4 w-4" /> Dashboard
            </TabsTrigger>
            <TabsTrigger value="orders" disabled={!ready}>
              <PackageSearch className="h-4 w-4" /> Orders
            </TabsTrigger>
            <TabsTrigger value="cashout" disabled={!ready}>
              <Wallet className="h-4 w-4" /> Cash-out
            </TabsTrigger>
          </TabsList>

          <TabsContent value="upload">
            <UploadTab onResult={handleResult} hasResult={ready} />
          </TabsContent>

          <TabsContent value="dashboard">
            {result && <DashboardTab result={result} onShowOrders={() => setTab('orders')} />}
          </TabsContent>

          <TabsContent value="orders">
            {result && <OrdersTable orders={result.orders} />}
          </TabsContent>

          <TabsContent value="cashout">
            {result && <CashoutTab groups={cashoutGroups} result={result} />}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
