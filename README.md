# Bosta Reconciliation

A single-page web app that reconciles Shopify orders against Bosta shipments and
Bosta cash-cycle settlements, and reports what was delivered, what came back,
what fees were charged and what cash actually landed.

Everything runs in the browser: the three Excel exports are parsed client-side
with SheetJS, and no data is sent anywhere.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build into dist/
npm run preview  # serve the production build
```

## Input files

Upload all three exports on the **Upload** tab, then press **Run Reconciliation**.
Column headers are matched case- and whitespace-insensitively; anything the
parser expects but cannot find is reported on the drop zone.

| File | Join key | Notes |
| --- | --- | --- |
| `Shopify_Orders.xlsx` | `Name` | One row per line item — rows are grouped into orders |
| `Bosta_Orders.xlsx` | `Business Reference Number` | Dates arrive as Excel serial numbers |
| `Bosta_Cash_Cycle.xlsx` | `Order Reference` | Fees, net value and cash-out cycle |

Both joins are trimmed, case-insensitive string equality on the Shopify order
number (`#3149`).

## How an order is classified

`reconStatus` starts from the latest Bosta delivery state:

| Status | Meaning |
| --- | --- |
| ✅ Delivered | Bosta reports `Delivered` |
| ❌ Returned | `Returned to origin` / `Returned` |
| 🔄 In Progress | `Created`, `Ready to Dispatch`, `Route assigned`, `Received at warehouse` |
| 🔁 Exchange | `Exchanged & Returned` |
| ⚠️ Exception | Rejected return, or 3+ delivery attempts |
| 📦 Not Shipped | In Shopify with no matching Bosta shipment |
| ⏳ Fees Pending | Shipment finished, but no cash-cycle row yet |

Two derived fields are kept side by side: `deliveryStatus` is the delivery
outcome on its own (what the dashboard charts), while `reconStatus` overlays
`fees_pending` on finished shipments that have not settled (what the orders
table filters on).

### Multiple shipments per order

An order can produce several Bosta rows — the outbound `SEND` plus an `RTO` or
exchange leg. A delivered outbound leg wins, since that is the leg that settles;
otherwise the most recent leg is shown, because it carries the parcel's current
state. The COD figure is always read from the **outbound** leg: a return leg
carries `0` and would otherwise read as a mismatch on every returned order.

### COD mismatch

Flagged when the outbound COD differs from the Shopify order total by more than
10 EGP (`COD_MISMATCH_TOLERANCE` in `src/lib/reconcile.ts`).

## Project layout

```
src/
├── types/index.ts        interfaces + status config
├── lib/
│   ├── sheet.ts          xlsx reading and tolerant header lookup
│   ├── parseShopify.ts   parse + group by order number
│   ├── parseBosta.ts     parse Bosta shipments
│   ├── parseCashCycle.ts parse settlements
│   ├── reconcile.ts      join, status assignment, summaries, cash-out groups
│   ├── utils.ts          Excel date conversion, EGP formatting
│   └── cn.ts             Tailwind class merge
└── components/
    ├── UploadTab.tsx        three drop zones + run button
    ├── DashboardTab.tsx     summary cards, donut, top cities, exceptions
    ├── OrdersTable.tsx      sortable, filterable order table
    ├── OrderDetailModal.tsx all three sources side by side
    ├── CashoutTab.tsx       settlement cycles + full fee breakdown
    ├── StatusBadge.tsx      shared status colours
    └── ui/                  shadcn/ui primitives
```

## Stack

React 18 · TypeScript · Vite · Tailwind CSS · shadcn/ui (Radix) · SheetJS ·
Recharts · lucide-react
