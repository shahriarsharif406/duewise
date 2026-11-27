# DueWise — Build Spec (v1, hackathon)

> Implementer: follow this file literally. Where it says MUST, do not improvise. Where something is unspecified, choose the simplest option and keep moving. Budget: ~2.5 h build. Cut list is in §11.

One-line pitch: **"See when each client really pays, which open invoices will slip, and when the cash actually lands — privately, in your browser."**

---

## 1. Design concept

**Metaphor — "Sand in the glass."** Every client is a real glass hourglass standing on a sunlit oak desk. Sand that has fallen = money already paid; sand still in the top bulb = money still open. Sand colour shows how late the client usually pays (golden = on time, coral = late). How *clear* the glass is shows how much evidence we have: crystal-clear glass = enough data, frosted glass = too little data ("foggy = uncertain"). Open invoices sit beside each hourglass as a small stack of coins; overdue coins are copper-coral. This is the **signature element**: honesty about uncertainty is visible in the material itself.

**Palette (exact, use CSS custom properties in `tokens.css`):**

| Token | Hex | Use |
|---|---|---|
| `--sky-top` | `#5BBEF0` | page/scene background gradient top |
| `--sky-mid` | `#9ED9E8` | gradient 55% stop |
| `--horizon` | `#FFC98B` | gradient bottom, fog colour |
| `--lagoon` | `#06474A` | panel base; panels use `rgba(6,71,74,0.90)` + `backdrop-filter: blur(14px) saturate(140%)` |
| `--lagoon-deep` | `#053B3D` | text on light/sky surfaces, landing headings |
| `--ink` | `#FFF6E6` | primary text on panels (≥6.4:1 on panel) |
| `--ink-muted` | `#BFE3DC` | secondary text on panels (≥5.0:1) |
| `--amber` | `#FFB020` | primary buttons, "medium" risk pill bg, chart cautious line |
| `--amber-ink` | `#2B1A00` | text on amber (9.2:1) |
| `--gold-text` | `#FFD35C` | highlighted numbers on panels (5.0:1) |
| `--teal` | `#19C3B1` | "ok"/"low risk" pill bg, chart likely line |
| `--teal-ink` | `#032B27` | text on teal (6.9:1) |
| `--coral` | `#FF6B4A` | "overdue"/"high" pill bg, expenses line |
| `--coral-ink` | `#2B0F06` | text on coral (6.4:1) |
| `--sky-accent` | `#9FE7F5` | links on panels (5.0:1) |
| `--focus` | `#FFD35C` | 3px focus ring, offset 2px |
| 3D sand gold | `#E9B949` | on-time sand |
| 3D sand coral | `#F0643C` | late sand |
| 3D brass | `#C8963E` | hourglass posts |
| 3D walnut | `#7A4A2A` | hourglass caps |
| 3D oak desk | `#D7A86E` | desk base colour |
| 3D coin gold | `#D9A441` / overdue `#E36B4F` | coins |

Forbidden: dark navy backgrounds, white/near-white page backgrounds, purple-blue gradients. Colour is never the only signal: every pill has a text label.

**Fonts (self-hosted via npm, no CDN):** Display = **Fraunces** (`@fontsource-variable/fraunces`), fallback `Georgia, "Times New Roman", serif` — used for brand, h1/h2 and big KPI numbers. Body/UI = **Manrope** (`@fontsource-variable/manrope`), fallback `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`. All numbers use `font-variant-numeric: tabular-nums`.

**Spacing scale:** `--s1:4px --s2:8px --s3:12px --s4:16px --s5:24px --s6:32px --s7:48px`. Radius: panels 16px, pills 999px, inputs 10px. Panel shadow: `0 12px 32px rgba(5,59,61,0.28)`.

**Motion language:** UI entrance `cubic-bezier(0.16,1,0.3,1)` (expo-out) 320 ms; drawer slide 380 ms same curve; hover/press 160 ms `ease-out`; camera moves `easeInOutCubic`; 3D intro 2.6 s total (§8.6). Under `prefers-reduced-motion: reduce` all CSS transitions become 0.01 ms and the 3D scene renders its final state with no intro and no idle motion.

---

## 2. File tree

```
duewise/
  SPEC.md                      this file
  README.md                    §10.3
  LICENSE                      MIT (§10.4)
  .gitignore                   node_modules, dist, coverage, .DS_Store
  package.json                 §10.1
  tsconfig.json                strict, target ES2020, moduleResolution "bundler", types ["vite/client"]
  vite.config.ts               §10.2 (also holds Vitest config)
  index.html                   shell, <div id="app">, meta description, theme-color #5BBEF0
  .github/workflows/deploy.yml GitHub Pages deploy (§10.2)
  public/
    favicon.svg                simple hourglass glyph, amber + lagoon
  src/
    main.ts                    imports fonts + CSS, creates store, mounts landing, wires events
    types.ts                   all shared interfaces (§3)
    store.ts                   tiny observable store: get(), set(partial), subscribe(fn)
    settings.ts                Settings defaults + localStorage load/save (key "duewise.settings.v1"); NEVER stores invoice data
    data/
      sample-invoices.csv      §4.7 (imported with ?raw)
      sample.ts                export SAMPLE_CSV (raw import), SAMPLE_TODAY="2026-11-30", SAMPLE_FORECAST={currency:"USD",startingCash:2000,weeklyExpenses:3000}
    engine/                    PURE functions, no DOM, no three; 100% unit-testable
      dates.ts                 DayNum utils, date parsing, order detection
      csv.ts                   RFC-4180 tokenizer + delimiter detection
      importer.ts              header mapping, row normalisation, validation, dedupe -> ParseResult
      stats.ts                 quantile, median, mad, clientStats, pooled stats, confidence
      risk.ts                  late-risk + expected receipt per open invoice
      forecast.ts              weekly cash forecast
      format.ts                Intl money/date/relative helpers
      messages.ts              ladder stages, templates, rendering, mailto
      analyze.ts               orchestrator: ParseResult + Settings -> Analysis
    ui/
      dom.ts                   h(tag, attrs, ...children) helper, qs, clear, sr-only announce()
      landing.ts               hero, Try sample, drop zone, file input, CSV help, import report
      shell.ts                 dashboard layout: header bar, left dock, bottom dock, drawer host, scene host
      header.ts                brand, KPIs, buttons (New import, Settings, 3D toggle)
      clientList.ts            client table (left dock tab 1)
      invoiceList.ts           open invoice list (left dock tab 2)
      forecastPanel.ts         bottom dock: inputs + SVG chart + summary + sr-only table
      forecastChart.ts         pure SVG builder (string/DOM) from Forecast
      drawer.ts                right drawer: client detail OR invoice messages
      ladderView.ts            message ladder UI (tone switch, steps, copy, mailto)
      settingsPanel.ts         settings popover
      importReport.ts          issues list (row, field, message, action)
      toast.ts                 polite live-region toasts
      fallbackShelf.ts         static SVG "shelf" of hourglasses (no WebGL / lite)
      tooltip.ts               floating tooltip for 3D hover
    scene/
      capability.ts            NOT lazy: webglAvailable(), shouldUseLite()
      scene3d.ts               LAZY entry: mountScene() -> SceneHandle
      hourglass.ts             geometry builders (profile, glass, sand piles)
      textures.ts              procedural CanvasTextures (wood, sand grain, background, contact shadow)
      intro.ts                 timeline + easing functions
      layout.ts                hourglass positions for N clients / viewport
    styles/
      tokens.css               §1 tokens
      base.css                 reset, typography, focus, sr-only, reduced-motion
      layout.css               landing, shell docks, drawer, mobile sheet
      components.css           buttons, pills, tables, inputs, segmented control, chart
  tests/
    fixtures/tiny.csv          §9.1
    dates.test.ts  csv.test.ts  importer.test.ts  stats.test.ts
    risk.test.ts  forecast.test.ts  messages.test.ts  sample.test.ts
```

---

## 3. Data model (`src/types.ts`)

```ts
export type DayNum = number;            // whole days since 1970-01-01 (UTC). All dates are DayNum internally.
export type DateOrder = 'DMY' | 'MDY';
export type Confidence = 'none' | 'insufficient' | 'low' | 'ok';   // n=0 | 1-2 | 3-5 | >=6
export type RiskBand = 'low' | 'medium' | 'high' | 'overdue';
export type Basis = 'client' | 'pooled' | 'beyond';
export type Tone = 'friendly' | 'neutral' | 'firm';
export type StageId = 'headsUp' | 'dueDay' | 'polite' | 'firm' | 'final';
export type FieldKey = 'invoiceId'|'client'|'contact'|'email'|'amount'|'currency'|'issued'|'due'|'paid';

export interface Invoice {
  id: string;              // from CSV or "ROW-<line>"
  client: string;          // trimmed, internal whitespace collapsed
  clientKey: string;       // client.toLowerCase()
  contact?: string;
  email?: string;
  amount: number;          // > 0, major units (e.g. 1234.5)
  currency: string;        // ISO-4217 upper-case, /^[A-Z]{3}$/
  issued: DayNum;
  due: DayNum;             // >= issued
  paid?: DayNum;           // undefined = open
  line: number;            // 1-based CSV line (header = line 1)
}

export interface ImportIssue {
  line: number;            // 0 = file-level
  field?: FieldKey;
  message: string;         // human sentence, see §4.6
  action: 'skipped' | 'adjusted' | 'note';
}

export interface ParseResult {
  invoices: Invoice[];
  issues: ImportIssue[];
  mapping: Partial<Record<FieldKey, number>>;
  headers: string[];
  delimiter: ',' | ';' | '\t';
  dateOrder: DateOrder;
  dateOrderAmbiguous: boolean;  // true if no slash-date disambiguated the order
  totalRows: number;            // data rows seen (excluding blank lines)
  fatal?: string;               // set when nothing usable (e.g. missing required column); invoices = []
}

export interface ClientStats {
  key: string; name: string;
  currencies: string[];              // sorted by total billed desc
  primaryCurrency: string;           // currencies[0]
  nPaid: number; nOpen: number; nOverdue: number;
  confidence: Confidence;
  daysToPay: number[];               // sorted asc, paid - issued
  daysLate: number[];                // sorted asc, paid - due (negative = early)
  medianDaysToPay: number | null;
  p25DaysToPay: number | null; p75DaysToPay: number | null; p90DaysToPay: number | null;
  madDaysToPay: number | null;       // scaled MAD (x1.4826)
  medianDaysLate: number | null;
  onTimeRate: number | null;         // share of paid with paid <= due
  paidTotal: Record<string, number>; // per currency
  openTotal: Record<string, number>; // per currency
  openShare: number;                 // primaryCurrency: open / (open + paid), 0 if both 0
}

export interface OpenAssessment {
  invoice: Invoice;
  ageDays: number;                   // today - issued
  daysPastDue: number;               // today - due (negative = not yet due)
  risk: number;                      // 0..1, 1 if overdue
  band: RiskBand;
  basis: Basis;                      // which distribution produced the dates
  riskEvidence: { clientN: number; clientLate: number; pooledN: number; pooledLate: number };
  expectedP50: DayNum;               // >= today
  expectedP90: DayNum;               // >= expectedP50
  futureIssue: boolean;              // issued > today: excluded from risk/forecast/messages
}

export interface ForecastWeek { start: DayNum; likelyIn: number; cautiousIn: number; expenses: number; likelyBalance: number; cautiousBalance: number }
export interface Forecast {
  currency: string; weeks: ForecastWeek[];            // always 8
  startingCash: number; weeklyExpenses: number;
  beyondLikely: number; beyondCautious: number;       // amounts landing after week 7
  firstNegativeLikely: number | null;                 // week index or null
  firstNegativeCautious: number | null;
  minLikely: number; minCautious: number;             // lowest balance over 8 weeks
}

export interface LadderStep {
  stage: StageId; sendDate: DayNum; status: 'past' | 'current' | 'upcoming';
  subject: string; body: string;
}
export interface MessageLadder { invoiceId: string; tone: Tone; currentStage: StageId | null; steps: LadderStep[]; mailtoHref(step: LadderStep): string }

export interface Settings {
  senderName: string;              // default "Your name"
  paymentInstructions: string;     // default ""
  locale: string;                  // one of LOCALES, default navigator.language if listed else "en-US"
  tone: Tone;                      // default "neutral"
  dateOrderOverride: 'auto' | DateOrder;  // default "auto"
  defaultTermsDays: number;        // default 30
  todayOverride: string | null;    // "YYYY-MM-DD" or null = real local today
  forecastCurrency: string | null; startingCash: number; weeklyExpenses: number;
  scene3d: boolean;                // default true
}

export interface Analysis {
  today: DayNum;
  clients: ClientStats[];          // sorted by open amount in primary currency desc, then name
  pooledDaysLate: number[];        // sorted asc
  pooledDaysToPay: number[];
  open: OpenAssessment[];          // sorted: overdue (daysPastDue desc), then risk desc, then due asc
  currencies: string[];            // all currencies, by open total desc
  forecast: Forecast | null;       // null if no open invoices in the chosen currency
}
```
`LOCALES = ['en-US','en-GB','de-DE','fr-FR','es-ES','pt-BR','ja-JP']` (format locale only; UI and message text stay English — say so in Settings: "Formats numbers and dates. Message text is English.").

---

## 4. CSV import (`csv.ts`, `importer.ts`, `dates.ts`)

### 4.1 Tokenizer (`parseCsv(text): {rows: string[][], delimiter}`)
- Strip leading BOM `﻿`. Normalise `\r\n` and `\r` to `\n`.
- Delimiter: count `,` `;` `\t` in the first line *outside quotes*; pick the max; ties → `,`.
- RFC-4180: fields may be quoted with `"`; `""` inside quotes = literal `"`; quoted fields may contain delimiter and newlines.
- Drop rows where every cell is empty after trim. Limits: file > 5 MB or > 5000 data rows → `fatal: "File too large (max 5 MB / 5,000 rows)."`.

### 4.2 Header mapping
`norm(h) = h.toLowerCase().replace(/[^a-z0-9]/g,'')`. First header whose norm is in the alias list wins; each column used once; check fields in order `invoiceId, client, contact, email, amount, currency, issued, due, paid`.

| Field | Required | Aliases (normalised) |
|---|---|---|
| client | yes | client, clientname, customer, customername, company, billto, payer, account |
| amount | yes | amount, total, amountdue, invoiceamount, totalamount, grandtotal, value, sum |
| issued | yes | issued, issuedate, issuedon, dateissued, invoicedate, date, created, createdat |
| due | no (default issued + defaultTermsDays, issue action "adjusted") | due, duedate, dueon, datedue, paymentdue |
| paid | no (missing column → all open) | paid, paiddate, paidon, datepaid, paymentdate, settled, settledon, receiveddate, datereceived |
| currency | no | currency, ccy, cur, currencycode |
| invoiceId | no | invoiceid, invoice, invoiceno, invoicenumber, number, id, ref, reference |
| email | no | email, clientemail, contactemail, billingemail |
| contact | no | contact, contactname, attention, attn |

Missing required column → `fatal: "Couldn't find a column for <Client|Amount|Issue date>. Rename the header to one of: <aliases>."` The landing import report shows detected mapping as chips: `Client → "Customer"`. (No manual remapping UI in v1.)

### 4.3 Dates (`dates.ts`)
- `toDay(y,m,d)`: validate real calendar date (Feb 30 invalid; leap years) → `Math.round(Date.UTC(y,m-1,d)/86400000)`; `fromDay(n)` → `{y,m,d}` via `new Date(n*86400000)` UTC getters; `isoOf(n)` → `"YYYY-MM-DD"`.
- `todayLocal()` = DayNum of the user's local calendar date (`new Date()` local getters → toDay).
- Accepted forms (trimmed; for ISO with time `T…` or space+time, take the date part):
  1. `YYYY-MM-DD`, `YYYY/MM/DD`, `YYYY.MM.DD`
  2. `A/B/YYYY` or `A-B-YYYY` or `A.B.YYYY` (1–2 digit A,B; 2-digit year → 2000+yy) — order per `dateOrder`
  3. English month names: `D MMM YYYY`, `D MMMM YYYY`, `MMM D, YYYY`, `MMMM D YYYY` (case-insensitive, 3-letter prefix match)
  4. Anything else → invalid.
- `detectDateOrder(samples: string[]) → {order, ambiguous}`: over all form-2 values in issued/due/paid columns: if any A > 12 → `DMY`; else if any B > 12 → `MDY`; else `{order:'DMY', ambiguous:true}` (also ambiguous:false + DMY when there are no form-2 values). `settings.dateOrderOverride` (if not `auto`) wins. If ambiguous, show a banner in the import report: "Dates like 03/04/2026 are ambiguous. We read them as DD/MM/YYYY. [Switch to MM/DD/YYYY]" — the button sets the override and re-imports.

### 4.4 Amount & currency
`parseAmount(raw) → {value:number|null, symbolCurrency?:string}`:
1. Detect symbol: `$`→USD, `€`→EUR, `£`→GBP, `¥`→JPY, `₹`→INR; also a leading/trailing 3-letter code `[A-Z]{3}`.
2. Remove everything except digits `, . -`. Parentheses `(…)` → negative.
3. If both `,` and `.` present: the one appearing last is the decimal separator; remove the other.
   Else if only `,`: if it occurs once and exactly 1–2 digits follow it → decimal; else thousands (remove).
   Else if only `.`: if more than one `.` → thousands (remove all); else decimal.
4. `Number()`; NaN → null.
Currency per row = currency column (upper-cased, must match `/^[A-Z]{3}$/`) → else symbolCurrency → else `"USD"` with one file-level note `"No currency column; assumed USD."` (line 0, action note, only once).

### 4.5 Row rules (in this order; first failing "skipped" rule stops the row)
1. client empty → skipped "Missing client name."
2. amount null → skipped "Amount '<raw>' is not a number."; amount ≤ 0 → skipped "Zero or negative amount (credit notes are not supported)."
3. issued invalid → skipped "Issue date '<raw>' is not a valid date."
4. due empty → due = issued + defaultTermsDays, adjusted "No due date; assumed <N>-day terms." (one per row). due invalid → skipped. due < issued → due = issued, adjusted "Due date before issue date; set to issue date."
5. paid present but invalid → skipped. paid < issued → skipped "Paid date is before issue date."
6. paid > today → paid = undefined, adjusted "Paid date is in the future; treated as open."
7. issued > today → kept, note "Issue date is after today; excluded from risk and forecast."
8. id = invoiceId cell trimmed or `ROW-<line>`. Duplicate: same `clientKey + '|' + id.toLowerCase()` as an earlier accepted row → skipped "Duplicate of line <n>." For generated ids, duplicate = identical (clientKey, amount, currency, issued, due, paid) tuple.
9. email kept only if it matches `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`.
`importCsv(text, settings, today): ParseResult`. `today` is needed for rules 6–7.

### 4.6 UI for issues
Import report (collapsible, in landing after a failed import, and in header "Import: 43 rows, 2 skipped ▸"): table `Line | Field | Problem | What we did`. If `invoices.length === 0` stay on landing and show the report + fatal message.

### 4.7 Sample dataset — `src/data/sample-invoices.csv` (copy byte-exact; 43 invoices, 6 clients, USD/EUR/GBP, demo today **2026-11-30**)
```
invoice_id,client,contact,email,amount,currency,issue_date,due_date,paid_date
INV-1001,Northwind Studio,Maya,maya@northwind.example,2400.00,USD,2026-01-12,2026-02-11,2026-02-08
INV-1002,Atlas Logistics,Daniel,ap@atlas-logistics.example,5200.00,USD,2026-01-20,2026-02-19,2026-03-05
INV-1003,"Kestrel & Finch",Oliver,accounts@kestrelfinch.example,4200.00,GBP,2026-01-26,2026-02-25,2026-02-28
INV-1004,Brightline Health,Sofia,finance@brightline.example,3200.00,EUR,2026-02-02,2026-02-16,2026-02-14
INV-1005,Northwind Studio,Maya,maya@northwind.example,1850.00,USD,2026-02-09,2026-03-11,2026-03-10
INV-1006,Atlas Logistics,Daniel,ap@atlas-logistics.example,4800.00,USD,2026-02-24,2026-03-26,2026-04-17
INV-1007,Brightline Health,Sofia,finance@brightline.example,3200.00,EUR,2026-03-02,2026-03-16,2026-03-21
INV-1008,Northwind Studio,Maya,maya@northwind.example,2400.00,USD,2026-03-09,2026-04-08,2026-04-04
INV-1009,"Kestrel & Finch",Oliver,accounts@kestrelfinch.example,3900.00,GBP,2026-03-16,2026-04-15,2026-05-26
INV-1010,Atlas Logistics,Daniel,ap@atlas-logistics.example,5200.00,USD,2026-03-30,2026-04-29,2026-05-10
INV-1011,Northwind Studio,Maya,maya@northwind.example,3100.00,USD,2026-04-06,2026-05-06,2026-05-06
INV-1012,Brightline Health,Sofia,finance@brightline.example,2900.00,EUR,2026-04-06,2026-04-20,2026-04-20
INV-1013,Northwind Studio,Maya,maya@northwind.example,2400.00,USD,2026-05-04,2026-06-03,2026-06-01
INV-1014,Atlas Logistics,Daniel,ap@atlas-logistics.example,6100.00,USD,2026-05-04,2026-06-03,2026-07-01
INV-1015,"Kestrel & Finch",Oliver,accounts@kestrelfinch.example,4200.00,GBP,2026-05-04,2026-06-03,2026-06-02
INV-1016,Brightline Health,Sofia,finance@brightline.example,3200.00,EUR,2026-05-11,2026-05-25,2026-06-02
INV-1017,Northwind Studio,Maya,maya@northwind.example,1850.00,USD,2026-06-08,2026-07-08,2026-07-09
INV-1018,Atlas Logistics,Daniel,ap@atlas-logistics.example,5200.00,USD,2026-06-08,2026-07-08,2026-07-25
INV-1019,Brightline Health,Sofia,finance@brightline.example,3600.00,EUR,2026-06-15,2026-06-29,2026-06-28
INV-1020,"Kestrel & Finch",Oliver,accounts@kestrelfinch.example,2600.00,GBP,2026-06-22,2026-07-22,2026-08-16
INV-1021,Lumen Apps,Priya,priya@lumenapps.example,1200.00,USD,2026-07-01,2026-07-16,2026-07-18
INV-1022,Northwind Studio,Maya,maya@northwind.example,2400.00,USD,2026-07-06,2026-08-05,2026-08-02
INV-1023,Atlas Logistics,Daniel,ap@atlas-logistics.example,4800.00,USD,2026-07-13,2026-08-12,2026-09-12
INV-1024,Brightline Health,Sofia,finance@brightline.example,3200.00,EUR,2026-07-20,2026-08-03,2026-08-15
INV-1025,"Kestrel & Finch",Oliver,accounts@kestrelfinch.example,4200.00,GBP,2026-08-03,2026-09-02,2026-09-10
INV-1026,Lumen Apps,Priya,priya@lumenapps.example,1500.00,USD,2026-08-03,2026-08-18,2026-08-18
INV-1027,Northwind Studio,Maya,maya@northwind.example,2750.00,USD,2026-08-10,2026-09-09,2026-09-08
INV-1028,Atlas Logistics,Daniel,ap@atlas-logistics.example,5200.00,USD,2026-08-17,2026-09-16,2026-10-05
INV-1029,Pinecone Media,Leo,leo@pinecone.example,2000.00,USD,2026-08-18,2026-09-17,2026-09-21
INV-1030,Lumen Apps,Priya,priya@lumenapps.example,1200.00,USD,2026-09-01,2026-09-16,2026-09-22
INV-1031,Northwind Studio,Maya,maya@northwind.example,2400.00,USD,2026-09-07,2026-10-07,2026-10-07
INV-1032,Brightline Health,Sofia,finance@brightline.example,3200.00,EUR,2026-09-07,2026-09-21,2026-09-23
INV-1033,Atlas Logistics,Daniel,ap@atlas-logistics.example,5500.00,USD,2026-09-14,2026-10-14,2026-10-29
INV-1034,"Kestrel & Finch",Oliver,accounts@kestrelfinch.example,3900.00,GBP,2026-09-14,2026-10-14,2026-11-17
INV-1035,Pinecone Media,Leo,leo@pinecone.example,2200.00,USD,2026-09-22,2026-10-22,2026-11-02
INV-1036,"Kestrel & Finch",Oliver,accounts@kestrelfinch.example,4500.00,GBP,2026-09-28,2026-10-28,
INV-1037,Lumen Apps,Priya,priya@lumenapps.example,1350.00,USD,2026-10-01,2026-10-16,2026-10-17
INV-1038,Atlas Logistics,Daniel,ap@atlas-logistics.example,5200.00,USD,2026-10-05,2026-11-04,
INV-1039,Pinecone Media,Leo,leo@pinecone.example,2100.00,USD,2026-10-26,2026-11-25,
INV-1040,Atlas Logistics,Daniel,ap@atlas-logistics.example,4800.00,USD,2026-11-02,2026-12-02,
INV-1041,Brightline Health,Sofia,finance@brightline.example,3400.00,EUR,2026-11-02,2026-11-16,
INV-1042,Northwind Studio,Maya,maya@northwind.example,2400.00,USD,2026-11-09,2026-12-09,
INV-1043,Lumen Apps,Priya,priya@lumenapps.example,1200.00,USD,2026-11-17,2026-12-02,
```
Story it tells: Northwind reliable; Atlas always ~18 days late; Brightline (EUR, 14-day terms) slightly late; Kestrel & Finch (GBP) erratic; Lumen Apps only 4 paid (low confidence); Pinecone Media only 2 paid (too little data → pooled fallback).
"Try sample data" loads this with `today = 2026-11-30` (sets `todayOverride` for the session only, shown in the header as "As of 30 Nov 2026 (demo date)") and forecast preset USD / starting cash 2,000 / weekly expenses 3,000. "Download sample CSV" creates a Blob download of the same text (filename `duewise-sample.csv`).

---

## 5. Engine algorithms

### 5.1 Basic statistics (`stats.ts`)
```
quantile(xs, q):            // linear interpolation (R type 7 / numpy default)
  s = sort asc; n = len; if n == 0 return null
  h = (n-1)*q; lo = floor(h); hi = ceil(h)
  return s[lo] + (h - lo) * (s[hi] - s[lo])
median(xs) = quantile(xs, 0.5)
mad(xs) = 1.4826 * median(|x - median(xs)| for x in xs)     // 0 when all equal
confidence(n) = n==0 ? 'none' : n<3 ? 'insufficient' : n<6 ? 'low' : 'ok'
```
### 5.2 Per-client stats
For each paid invoice with `issued <= today`: `dtp = paid - issued` (≥0, guaranteed by import), `late = paid - due`.
`ClientStats` fields per §3; `onTimeRate = count(late <= 0)/nPaid`; `nOverdue = open with today > due`; totals per currency; `primaryCurrency` = currency with highest (paid+open) total, ties alphabetical; `openShare` computed in primaryCurrency.
Pooled arrays: all clients' `daysLate` and `daysToPay` concatenated, sorted.
Display text (client drawer, built in UI):
- n ≥ 3: "Usually pays **{median} days** after issue · 9 in 10 within **{ceil p90} days** · spread ±{round mad} days · {onTime}% on time · based on **{n} paid invoices**." (median shown with at most 1 decimal, drop `.0`)
- confidence `low`: amber note "Based on only {n} paid invoices — treat as a rough guide."
- `insufficient`: coral note "Only {n} paid invoice(s) — too little data to describe this client. Forecasts for this client use your overall history across all clients." Still list the raw days ("Paid in 34 and 41 days").
- `none`: "No paid invoices yet."
- If mad == 0 and n ≥ 3: replace spread with "very consistent".

### 5.3 Late risk & expected receipt (`risk.ts`) — conditional empirical survival with shrinkage
Work in **days late relative to due** so clients with different terms can be pooled. Constants: `M = 3` (prior strength), `MIN_SET = 3`.
```
assess(inv, clientStats, pooledLate, today):
  if inv.issued > today: return {futureIssue:true, risk:0, band:'low', basis:'beyond', expectedP50=expectedP90=inv.due, ...}
  a = today - inv.due                         // days past due (neg = not yet due)
  L_c = clientStats.nPaid >= 3 ? clientStats.daysLate : []      // n<3 -> ignore client, use pooled (say so in UI)
  S_c = [x in L_c where x >= a]               // historical invoices still unpaid at this point
  S_g = [x in pooledLate where x >= a]
  k_c = count(S_c, x > 0); k_g = count(S_g, x > 0)
  p_g = len(S_g) > 0 ? k_g / len(S_g) : 0.5
  risk = a > 0 ? 1 : (k_c + M * p_g) / (len(S_c) + M)
  band = a > 0 ? 'overdue' : risk >= 0.6 ? 'high' : risk >= 0.3 ? 'medium' : 'low'
  if len(S_c) >= MIN_SET: basis='client', S=S_c
  elif len(S_g) >= MIN_SET: basis='pooled', S=S_g
  else: basis='beyond'
  if basis != 'beyond':
     p50 = inv.due + floor(quantile(S,0.5) + 0.5)     // JS: Math.round semantics; use Math.floor(x+0.5) explicitly
     p90 = inv.due + ceil(quantile(S,0.9))
  else:
     p50 = today + 7;  p90 = today + 21              // placeholder; UI says "older than almost all paid invoices — rough placeholder"
  p50 = max(p50, today); p90 = max(p90, today, p50)
  riskEvidence = {clientN: len(S_c), clientLate: k_c, pooledN: len(S_g), pooledLate: k_g}
```
UI display of risk: percent rounded to nearest 5 (`Math.round(risk*20)*5`), e.g. "High · ~90%". Tooltip/aria: "Based on {clientN} similar invoices from this client and {pooledN} across all clients." For basis pooled: "Not enough history for this client — using all clients." Expected receipt text: "Likely by {fmt p50} · cautious {fmt p90}" (never a single date).

### 5.4 Weekly cash forecast (`forecast.ts`)
```
forecast(open: OpenAssessment[], currency, startingCash, weeklyExpenses, today):
  W = 8; weeks k = 0..7, start_k = today + 7k
  for a in open where !futureIssue and invoice.currency == currency:
     wl = floor((a.expectedP50 - today)/7); wc = floor((a.expectedP90 - today)/7)
     if wl < W: likelyIn[wl] += amount else beyondLikely += amount
     if wc < W: cautiousIn[wc] += amount else beyondCautious += amount
  cumL = cumC = 0
  for k: cumL += likelyIn[k]; cumC += cautiousIn[k]
     expenses_k = weeklyExpenses
     likelyBalance_k   = startingCash + cumL - weeklyExpenses*(k+1)
     cautiousBalance_k = startingCash + cumC - weeklyExpenses*(k+1)
  firstNegative* = first k with balance < 0, else null; min* = min balance
```
Returns null if no open invoices in `currency`. Default currency = `settings.forecastCurrency` if present in data, else currency with the largest open total. Amounts are never converted between currencies (UI note: "Per currency. No exchange-rate conversion.").
Summary sentence (UI): if weeklyExpenses==0 and startingCash==0 → "Expected in next 8 weeks: {sum likely} likely, {sum cautious} in the cautious case." Else: "Cautious case: cash goes below zero in the week of {start}, lowest {minCautious}." or "Cautious case stays above zero for 8 weeks (lowest {minCautious})." plus same for likely. Append "{beyond} expected after 8 weeks." when > 0.

### 5.5 Edge cases (must hold)
- No paid invoices at all: pooled empty → every not-due invoice risk 0.5 (`p_g` default), basis beyond; banner "No paid history yet — add paid invoices to see real patterns."
- All values equal: mad 0, all quantiles equal (no division by zero anywhere).
- Paid same day as issue: dtp 0 valid.
- Negative dtp, zero/negative amounts, duplicates, invalid dates: removed at import (§4.5), never reach the engine.
- Future paid → open; future issue → excluded from risk/forecast/messages, shown greyed "Not issued yet".
- Mixed currencies within one client: stats on days use all invoices; money totals per currency.
- Clients > 8: 3D shows the top 8 by open amount; the 2D list shows all; header note "3D shows 8 of N clients".

---

## 6. Message engine (`messages.ts`, `format.ts`)

### 6.1 Formatting
- `fmtMoney(v, cur, locale) = new Intl.NumberFormat(locale,{style:'currency',currency:cur}).format(v)`
- `fmtDate(day, locale) = new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day*86400000))`
- `fmtDays(n) = n === 1 ? '1 day' : `${n} days``
- Wrap all Intl calls in try/catch → fallback `en-US`.

### 6.2 Stages
| Stage | sendDate | Subject |
|---|---|---|
| headsUp | due − 1 | `Reminder: invoice {id} due {dueDate}` |
| dueDay | due | `Invoice {id} due today` |
| polite | due + 3 | `Invoice {id} is {daysOverdue} overdue` |
| firm | due + 10 | `Second reminder: invoice {id} is {daysOverdue} overdue` |
| final | due + 21 | `Final reminder: invoice {id} ({amount})` |

`currentStage(o)` with `o = today − due`: `o < −3 → null`; `−3..−1 → headsUp`; `0 → dueDay`; `1..7 → polite`; `8..21 → firm`; `≥22 → final`.
Step status: the current stage → `current`; steps before it (by order) → `past`; after → `upcoming`; if currentStage null all are `upcoming`.
Placeholder values are computed **as of** `asOf = status==='current' ? today : sendDate`: `daysOverdue = fmtDays(max(0, asOf − due))`, `replyBy = fmtDate(asOf + 5)`. `{amount}` = fmtMoney, `{dueDate}` = fmtDate(due), `{id}` = invoice id, `{name}` = contact if present else `{client} team`, `{sender}` = settings.senderName.

### 6.3 Body assembly (exact; `\n` newlines; apostrophes are ASCII `'`, dashes are U+2014 `—`)
```
body = greeting[tone] + " " + name + ",\n\n" + core[stage][tone]
     + (paymentInstructions.trim() ? "\n\nPayment details: " + paymentInstructions.trim() : "")
     + "\n\n" + closing[tone] + "\n" + sender
greeting: friendly "Hi", neutral "Hello", firm "Dear"
closing:  friendly "Thanks so much,", neutral "Kind regards,", firm "Regards,"
```
core templates:

**headsUp**
- friendly: `Just a quick heads-up that invoice {id} for {amount} is due on {dueDate}. If it's already scheduled, thank you — please ignore this note.`
- neutral: `This is a reminder that invoice {id} for {amount} is due on {dueDate}.`
- firm: `Invoice {id} for {amount} is due on {dueDate}. Please make sure payment is scheduled by that date.`

**dueDay**
- friendly: `Invoice {id} for {amount} is due today ({dueDate}). If you've already sent it, thank you!`
- neutral: `Invoice {id} for {amount} is due today, {dueDate}. Please let me know once payment has been sent.`
- firm: `Invoice {id} for {amount} is due today, {dueDate}. Please process payment today.`

**polite**
- friendly: `I noticed invoice {id} for {amount} (due {dueDate}) is still open — it's now {daysOverdue} past due. Could you check on it when you get a chance?`
- neutral: `Invoice {id} for {amount} was due on {dueDate} and is now {daysOverdue} overdue. Could you confirm when payment will be made?`
- firm: `Invoice {id} for {amount} was due on {dueDate} and remains unpaid, {daysOverdue} overdue. Please confirm a payment date.`

**firm**
- friendly: `Following up again on invoice {id} for {amount}, which is now {daysOverdue} overdue (due {dueDate}). If something is holding it up, such as a missing PO number or billing detail, tell me and I'll sort it out quickly.`
- neutral: `Invoice {id} for {amount} is now {daysOverdue} overdue (due {dueDate}). Please arrange payment or let me know if there is an issue with the invoice.`
- firm: `Invoice {id} for {amount} is {daysOverdue} overdue (due {dueDate}). Please arrange payment by {replyBy}, or reply with the reason for the delay.`

**final** (factual; no legal claims, no fees, no collections, no threats)
- friendly: `This is my last reminder about invoice {id} for {amount}, now {daysOverdue} overdue (due {dueDate}). I'd really appreciate payment or a reply with a payment date by {replyBy}.`
- neutral: `Final reminder: invoice {id} for {amount} is {daysOverdue} overdue (due {dueDate}). Please pay or reply with a confirmed payment date by {replyBy}.`
- firm: `Final notice: invoice {id} for {amount} has been outstanding for {daysOverdue} past its due date of {dueDate}. Please pay in full or confirm a payment date in writing by {replyBy}.`

Rule: templates contain only facts from the CSV + user settings. Do not add late fees, interest, legal action, collections, or credit-reporting wording anywhere.

### 6.4 Actions
- `buildLadder(inv, tone, settings, today): MessageLadder` (pure).
- `mailtoHref(step) = 'mailto:' + encodeURIComponent(email ?? '') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)`.
- Copy: `navigator.clipboard.writeText(subject + "\n\n" + body)`; fallback: hidden textarea + `document.execCommand('copy')`; toast "Copied" / "Copy failed — select the text manually".
- Messages are not generated for `futureIssue` invoices. Ladder UI available for every open invoice; invoice list filter chip "Needs a nudge" = band overdue or high, or due within 3 days (default ON).

---

## 7. UI screens & states

### 7.1 Landing (`landing.ts`) — understood in 5 s
Full-viewport sky→horizon gradient (`linear-gradient(180deg,#5BBEF0 0%,#9ED9E8 55%,#FFC98B 100%)`). Centered lagoon panel, max-width 560px:
- Brand "DueWise" (Fraunces 40px) + inline SVG hourglass (gold sand).
- H1: "Know when your clients will really pay." Sub: "Load your invoice CSV. See each client's real payment pattern, which invoices will slip, and when the cash lands — with honest uncertainty."
- Primary button (amber, 56px tall, full width): **"Try sample data"**.
- Drop zone (dashed 2px `--ink-muted`, 120px tall, `role="button"`, `tabindex=0`, Enter/Space opens file picker, `aria-describedby` help): "Drop invoice CSV here or **browse**". Drag-over: border `--amber`, bg `rgba(255,176,32,0.12)`.
- Privacy line (plain text, no emoji): "Runs entirely in your browser. Nothing is uploaded. No account."
- Links: "CSV format" (expands a `<details>` listing columns + aliases from §4.2) · "Download sample CSV".
- Loading state: button shows spinner + "Reading…" (aria-busy). Error state: coral-outlined box with fatal message + import report.
- On idle (`requestIdleCallback` or setTimeout 1500) prefetch the 3D chunk: `import('./scene/scene3d')` (if not lite).

### 7.2 Dashboard shell (`shell.ts`) — desktop ≥ 1024px
Scene host = fixed full-viewport layer (z 0). All UI floats above (z 10) as **small translucent docked panels**; the central zone (middle 40% width × middle 50% height) MUST stay free of UI except tooltips.
- **Header bar** (top, 12px inset, height 56px, full width minus insets, panel style): brand left; KPI chips: "Open {top currency total} (+N currencies)", "Overdue {count}", "Likely in 30 days {amount in forecast currency}"; right: "As of {date}" (editable via Settings), buttons `New import`, `Settings`, `3D on/off` (aria-pressed).
- **Left dock** (left 12px, top 80px, width 320px, max-height `calc(100vh - 260px)`, scroll inside): tabs (role=tablist) **Clients** | **Open invoices**.
- **Bottom dock** (bottom 12px, centred, width `min(620px, calc(100vw - 680px))` but ≥ 420px; if viewport < 1280 it is placed bottom-left under the left dock instead): Forecast panel, collapsed height 56px (summary sentence + expand chevron), expanded height 230px.
- **Right drawer** (right 12px, top 80px, bottom 12px, width 380px, slides in with translateX 400→0, 380 ms). When open, the 3D view shifts left by drawerWidth/2 via `camera.setViewOffset` (animated 380 ms) so hourglasses stay visible.
- **Keyboard path into 3D:** the rows of the left dock "Clients" tab. Focus/hover on a row calls `scene.highlight(key)`; Enter/Space opens the drawer. No extra chip row.

### 7.3 Clients tab (`clientList.ts`)
`<table>` with caption (sr-only) "Clients and payment patterns". Columns: Client (name + coloured sand dot) · Pays in (median days, "n=9" small muted) · Confidence badge (`ok` teal "Solid data", `low` amber "Low data", `insufficient` coral "Too little data", `none` outline "No history") · On time (%) · Open (primary currency). Row = button-like (`tabindex=0`, `aria-label="Northwind Studio, usually pays in 29 days, based on 9 invoices, solid data, 2 open"`). Sorted per Analysis.

### 7.4 Open invoices tab (`invoiceList.ts`)
Filter chip "Needs a nudge" (toggle). List items: client · id · amount · due relative ("in 2 days", "due today", "14 days overdue") · risk pill ("Overdue", "High · ~90%", "Medium · ~45%", "Low · ~25%") · "Likely by {p50}". Click → drawer in invoice mode.

### 7.5 Drawer (`drawer.ts`)
`role="dialog"`, `aria-modal="false"`, `aria-labelledby` heading; focus moves to heading on open; `Esc` or close button closes and returns focus to the trigger.
- **Client mode:** name, confidence badge, stats text (§5.2), strip plot SVG (280×60: dots for each daysToPay on 0..max+5 axis, median tick in `--gold-text`, label "days from issue to paid"), list of that client's open invoices (as in 7.4) each with "Write follow-up" button → invoice mode.
- **Invoice mode:** invoice summary (amount, issued, due, status, risk pill + evidence sentence, expected range), tone segmented control (radiogroup Friendly/Neutral/Firm; default settings.tone), 5 ladder steps as `<details>` (current one open, labelled "Send now"; past "Earlier step"; upcoming "Planned {sendDate}"). Each step: subject line (read-only input), body (read-only textarea, 8 rows), buttons **Copy** and **Open in email** (`<a href=mailto…>`). If no email: note "No email in CSV — opens a blank draft."

### 7.6 Forecast panel (`forecastPanel.ts`, `forecastChart.ts`)
Inputs (inline, compact): Currency `<select>`, Starting cash, Weekly expenses (number inputs, min 0, step 100), all optional. Chart: inline SVG `viewBox="0 0 560 160"`, `width:100%`. X: 8 weeks (labels = fmtDate of week start, short "Dec 7"). Y: balance (or cumulative inflow when both inputs are 0). Draw: band between likely and cautious balance lines (fill `rgba(255,176,32,0.18)`), likely line `--teal` 2.5px, cautious line `--amber` 2.5px dashed `6 4`, zero line `--ink-muted` 1px, expenses implied (only when weeklyExpenses>0: cumulative expenses line `--coral` 1.5px). Weeks with negative cautious balance get a coral dot. `<title>` "Cash forecast", `<desc>` = summary sentence; plus an sr-only `<table>` of the 8 weeks. Legend with text labels "Likely", "Cautious", "Expenses".

### 7.7 Settings popover (`settingsPanel.ts`)
Fields: Your name / business; Payment instructions (textarea, e.g. bank/PayPal link — user text, inserted verbatim); Format locale (select LOCALES); Default tone; Date format (Auto / DD/MM/YYYY / MM/DD/YYYY → re-import current CSV text); Default payment terms (days); As-of date (date input; "Reset to today"); 3D scene toggle. Saved to localStorage on change (except as-of date when it came from sample). Invoice data is never saved.

### 7.8 States
- **Loading 3D:** small pill bottom-right "Building 3D scene…" (aria-live polite); 2D panels usable immediately.
- **3D failed / lite:** scene host shows `fallbackShelf.ts` — static SVG of up to 8 flat hourglasses on a wooden shelf strip, same colours/levels, each `<button>` with the same aria-label as client rows; note in header chip "Lite view".
- **Empty open invoices:** invoice tab "No open invoices — nice." Forecast collapsed with "Nothing outstanding to forecast."
- **Toasts:** `role="status"` live region, 3 s.

### 7.9 Mobile (≤ 640px, test at 390×844)
Scene occupies top 55vh (fixed). Header compresses to brand + "As of" + menu button (KPIs move into the sheet). Left dock + forecast become one **bottom sheet** (45vh, scrollable, rounded top 20px) with tabs Clients | Invoices | Forecast. Drawer becomes full-screen sheet sliding up (translateY). Tap targets ≥ 44px. No horizontal scroll at 390px (tables collapse to stacked rows: name line + stats line).

### 7.10 Accessibility
Landmarks: header, main, aside (drawer). Canvas `aria-hidden="true"`; scene host has an sr-only paragraph summarising: "3D view: {n} hourglasses, one per client. Use the client list to explore." Keyboard: Tab order header → left dock → bottom dock → drawer; arrow keys move within tablist and radiogroup; `Esc` closes drawer/popover. Visible focus ring everywhere. Contrast per §1 (all text ≥ 4.5:1 against panel colour). `lang="en"`.

---

## 8. 3D scene (`scene/*`)

### 8.1 API (scene3d.ts — the only lazy-loaded module)
```ts
export interface SceneClient { key: string; name: string; sandColor: string; openShare: number; openCount: number; overdueCount: number; confidence: Confidence; medianDaysToPay: number | null }
export interface SceneHandle { update(clients: SceneClient[]): void; highlight(key: string | null): void; setDrawerOffset(px: number): void; dispose(): void }
export async function mountScene(host: HTMLElement, clients: SceneClient[], opts: { reducedMotion: boolean; onHover(key: string|null, x: number, y: number): void; onSelect(key: string): void }): Promise<SceneHandle>
```
`sandColor` (computed in UI layer, not in scene): `t = medianDaysLate == null || confidence in (none, insufficient) ? 0.15 : clamp(medianDaysLate/20, 0, 1)`; colour = `new Color('#E9B949').lerp(new Color('#F0643C'), t)` → hex.

`capability.ts`: `webglAvailable()` tries `canvas.getContext('webgl2') || getContext('webgl')`. `shouldUseLite()` = `!settings.scene3d || !webglAvailable() || new URLSearchParams(location.search).has('lite') || (navigator.hardwareConcurrency ?? 8) <= 2 || (navigator as any).deviceMemory <= 2`. Reduced motion does NOT force lite; it disables animation (§8.6).

### 8.2 Renderer
`WebGLRenderer({antialias: devicePixelRatio < 2, powerPreference:'high-performance'})`; `setPixelRatio(min(devicePixelRatio, innerWidth <= 640 ? 1.5 : 2))`; `outputColorSpace = SRGBColorSpace`; `toneMapping = ACESFilmicToneMapping`, `toneMappingExposure = 1.05`; `shadowMap.enabled = true`, `type = PCFSoftShadowMap`. Canvas fills host; `ResizeObserver` on host → `setSize`, camera aspect, `updateProjectionMatrix`, re-apply view offset.
Environment: `pmrem = new PMREMGenerator(renderer)`; `scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture`; `scene.environmentIntensity = 0.8` (if property exists). Background: CanvasTexture 2×256 vertical gradient `#5BBEF0` (0) → `#9ED9E8` (0.55) → `#FFC98B` (1), `colorSpace = SRGBColorSpace`. Fog: `new Fog('#FFC98B', 11, 24)`. No network assets.

### 8.3 Lights
- Sun: `DirectionalLight('#FFE3B0', 2.6)` at (5, 8, 4) targeting (0,0.6,0); `castShadow`; `shadow.mapSize = 2048` desktop / 1024 mobile; shadow camera ortho ±5, near 1, far 25; `shadow.bias = -0.0004`, `shadow.normalBias = 0.02`, `shadow.radius = 4`.
- Fill: `HemisphereLight('#9AD4FF', '#E9A866', 0.55)`.
- Rim: `DirectionalLight('#BDEBFF', 0.6)` at (-6, 4, -5), no shadow.

### 8.4 Geometry & materials (hourglass.ts, textures.ts)
Units ≈ decimetres. Glass half-height `H = 0.72`, neck radius `rn = 0.045`, max radius `rm = 0.36`.
Profile: `r(y) = rn + (rm − rn) * pow(sin(π * 0.92 * |y|/H), 0.75)` for y ∈ [−H, H]; sample 49 points (y = −H + i·2H/48), ensure y=0 included. Glass = `LatheGeometry(points, 48)`.
- **Glass:** `MeshPhysicalMaterial({ color:'#FFFFFF', transmission:1, thickness:0.12, ior:1.5, roughness: {ok:0.04, low:0.18, insufficient:0.35, none:0.35}[confidence], metalness:0, clearcoat:1, clearcoatRoughness:0.05, attenuationColor:'#CFF5EF', attenuationDistance:2.5, specularIntensity:1, envMapIntensity:1.1 })`, side FrontSide, `castShadow=false`, `receiveShadow=false`.
- **Bottom sand pile:** interior radius `ri(y) = 0.93·r(y)`. Level `Lb = 0.15 + 0.7·(1 − openShare)` (fraction of H). Profile points: (0, −0.97H) → (ri(y), y) for 12 steps of y from −0.97H to `yb = −H + Lb·H` → mound apex (0, yb + 0.04). `LatheGeometry(…, 40)`.
- **Top sand pile:** level `Lt = 0.15 + 0.7·openShare` (0 → no mesh if openCount == 0). From y0 = 0.02 to `yt = 0.02 + Lt·H·0.9`; points (0, y0) → (ri(y), y) 12 steps → crater centre (0, yt − 0.05).
- **Sand material:** `MeshStandardMaterial({ color: sandColor, roughness:0.95, metalness:0, map: sandGrainTex, bumpMap: sandGrainTex, bumpScale: 0.6 })`; sandGrainTex = 128×128 canvas, per-pixel value 200–255 grey from seeded PRNG (mulberry32 seed 11), `RepeatWrapping`, repeat (4,4). Sand casts and receives shadow.
- **Caps (walnut):** `CylinderGeometry(0.46, 0.46, 0.07, 64)` ×2 per hourglass, one **InstancedMesh for all caps** (max 16). Material `MeshStandardMaterial({color:'#7A4A2A', roughness:0.55, map: woodTex})`, slight bevel not required.
- **Posts (brass):** `CylinderGeometry(0.022, 0.022, 1.44, 16)` ×3 per hourglass at radius 0.40, angles 90°, 210°, 330°; one **InstancedMesh for all posts** (max 24). `MeshStandardMaterial({color:'#C8963E', metalness:1, roughness:0.35})`.
- **Assembly** (group per client, desk at y=0): bottom cap centre y=0.035; glass centre y=0.79; top cap y=1.545; posts centre y=0.79. Total height 1.58. Clearly an hourglass (frame + two bulbs + sand) — never resembles drinkware.
- **Falling grains:** one global `InstancedMesh(IcosahedronGeometry(0.009, 0), sandMaterialNeutral, 24 × 8)`; for each hourglass with openCount > 0, 24 grains cycle from y_glass = −0.01 down to the bottom pile top, x/z jitter ±0.006, speed `v = clamp(0.9·30/(median ?? 30), 0.3, 1.6)` units/s, phase offsets i/24. Use `instanceColor` per grain = that client's sandColor. No grains when reduced motion.
- **Coins:** one global `InstancedMesh(CylinderGeometry(0.11,0.11,0.022,40), coinMat, 40)`; `coinMat = MeshStandardMaterial({metalness:1, roughness:0.28, color:'#FFFFFF'})` with `instanceColor` `#D9A441` (gold) or `#E36B4F` (overdue). Per client stack of `min(openCount,5)` at local (0.62, 0.011 + k·0.024, 0.18), overdue coins at the bottom of the stack; slight random yaw ±0.3 rad. Cast/receive shadow.
- **Contact shadows:** one global `InstancedMesh(PlaneGeometry(1.2,1.2), MeshBasicMaterial({map: radialShadowTex, transparent:true, depthWrite:false, opacity:0.5}), 8)` lying at y=0.002 under each hourglass; texture 128×128 radial gradient `rgba(60,35,15,0.55)` centre → 0 at r=64.
- **Desk:** `PlaneGeometry(16, 10)` rotated −π/2, `MeshStandardMaterial({color:'#D7A86E', roughness:0.6, map: deskWoodTex})`, receiveShadow. Wood texture: 1024×512 canvas, base `#D7A86E`, 140 horizontal wavy lines `y + 6·sin(x/90 + seed)` stroked `#6B3E1F` alpha 0.04–0.12 (mulberry32 seed 7), `RepeatWrapping`, repeat (2,1), `anisotropy = renderer.capabilities.getMaxAnisotropy()`, `colorSpace = SRGBColorSpace`. Caps use the same texture tinted by material colour.
- **Hit proxies:** per hourglass an invisible `Mesh(CylinderGeometry(0.5,0.5,1.7,12), MeshBasicMaterial({visible:false}))` at group centre, `userData.key`.
- **Highlight:** hovered/focused hourglass → scale its group to 1.04 (160 ms ease-out) and show a thin ring decal `RingGeometry(0.5,0.56,64)` on the desk with `MeshBasicMaterial({color:'#FFB020', transparent:true, opacity:0.9})` (one shared ring, moved to the highlighted hourglass, hidden otherwise).

### 8.5 Layout (layout.ts)
N = min(clients, 8). Desktop (host width > 640): single arc, `x_i = (i − (N−1)/2) · 1.3`, `z_i = −0.16 · (i − (N−1)/2)^2`. Mobile (≤ 640): rows of 3 (`x = (col − 1)·1.15`, `z = −row·1.4`), centred. Labels: `CSS2DRenderer` (three/examples/jsm/renderers/CSS2DRenderer.js) small pill under each hourglass (name, ≤ 18 chars with ellipsis, 12px, panel style, `aria-hidden`).

### 8.6 Camera & intro timeline (intro.ts)
`PerspectiveCamera(fov = 35 desktop / 50 mobile, aspect, 0.1, 60)`. Final pose desktop: position (0, 1.7, 5.6 + max(0, N−5)·0.45), target (0, 0.75, 0); mobile: position (0, 2.1, 7.4), target (0, 0.7, −0.6).
`OrbitControls`: enableDamping (0.08), enablePan false, minDistance 4.5, maxDistance 10, minPolarAngle 0.95, maxPolarAngle 1.35, azimuth limited ±0.45 rad around 0. Controls disabled during intro.
Intro (skip entirely if reduced motion → render final state once and only re-render on interaction/resize):
| t (ms) | Event | Easing |
|---|---|---|
| 0–2600 | camera dolly from (0, 3.2, 9.5) / target (0,0.9,0) to final pose | easeInOutCubic |
| 0–600 | hourglasses fade/scale from 0.85→1 staggered 70 ms per index | expo-out |
| 600–2400 | bottom sand pile scale.y 0.001→1 (anchored at pile base) and top pile scale.y 1.6→1 | easeOutCubic |
| 1800–2600 | coins drop from +0.6 y to rest, stagger 80 ms | easeOutBack (overshoot 1.2) |
| 2600+ | controls enabled; idle camera sway x = ±0.15·sin(2πt/12000); grains fall | — |
`easeInOutCubic(t) = t<0.5 ? 4t³ : 1 − (−2t+2)³/2`; `easeOutCubic = 1 − (1−t)³`; `easeOutBack(t) = 1 + 2.2(t−1)³ + 1.2(t−1)²`. Sway stops permanently after the first user drag.

### 8.7 Interaction
Pointer move → stored; raycast once per frame against hit proxies → `onHover(key, screenX, screenY)` (tooltip positioned by UI at projected top of hourglass; content: name, "Pays in ~{median} days (n={n})", confidence label, open amount). Click/tap (pointerup with < 6px movement) → `onSelect(key)` → drawer client mode. `highlight(key)` from 2D list focus/hover. Cursor `pointer` on hover.

### 8.8 Performance & lifecycle
- Draw calls ≤ 40 for 8 clients (glass + 2 piles each = 24, + caps, posts, coins, grains, shadows, desk, ring instanced).
- Render loop via `renderer.setAnimationLoop`; pause on `document.hidden`; in reduced-motion mode render on demand only.
- Adaptive quality: after intro, measure average frame time over 120 frames; if > 25 ms → `setPixelRatio(1)` and `shadowMap.enabled=false` (update materials `needsUpdate`).
- `update(clients)`: dispose old per-client meshes and rebuild (cheap).
- `dispose()`: `setAnimationLoop(null)`, remove listeners, disconnect ResizeObserver, traverse scene disposing geometries/materials/textures, `pmrem.dispose()`, `controls.dispose()`, `renderer.dispose()`, `renderer.forceContextLoss()`, remove canvas + CSS2D element. Called on "New import" and when 3D is toggled off.
- Any exception in mountScene → caller catches, shows fallback shelf + toast "3D unavailable — showing lite view."

---

## 9. Tests

All engine tests run in Node (`environment: 'node'`). Read the fixture with `readFileSync(new URL('./fixtures/tiny.csv', import.meta.url), 'utf8')`. Use `toBeCloseTo(x, 4)` for non-integers. Normalise Intl spaces in assertions with `.replace(/\s/g,' ')` (de-DE/fr-FR use U+00A0/U+202F).

### 9.1 Fixture `tests/fixtures/tiny.csv` (byte-exact; today = 2026-03-01; defaultTermsDays 30; dateOrderOverride auto)
```
Invoice No.,Customer,Total,Currency,Invoice Date,Due Date,Date Paid
A-1,Acme Studio,"1,000.00",USD,01/01/2026,31/01/2026,21/01/2026
A-2,Acme Studio,"1,000.00",USD,05/01/2026,04/02/2026,09/02/2026
A-3,Acme Studio,"1,000.00",USD,10/01/2026,09/02/2026,09/02/2026
A-4,Acme Studio,"1,000.00",USD,15/01/2026,14/02/2026,24/02/2026
A-5,Acme Studio,"1,000.00",USD,20/01/2026,19/02/2026,14/02/2026
A-6,Acme Studio,"1,000.00",USD,10/02/2026,12/03/2026,
B-1,Beta GmbH,500,EUR,02/01/2026,16/01/2026,12/01/2026
B-2,Beta GmbH,500,EUR,08/01/2026,22/01/2026,07/02/2026
B-3,Beta GmbH,500,EUR,20/01/2026,03/02/2026,
B-4,Beta GmbH,800,EUR,20/02/2026,06/03/2026,
A-1,Acme Studio,"1,000.00",USD,01/01/2026,31/01/2026,21/01/2026
A-7,Acme Studio,"1,000.00",USD,30/02/2026,30/03/2026,
A-8,Acme Studio,0,USD,15/02/2026,17/03/2026,
B-5,Beta GmbH,500,EUR,10/02/2026,24/02/2026,01/02/2026
```

### 9.2 Unit tests and expected values
**dates.test.ts**
- `toDay(2026,3,1) === 20513`; `toDay(2026,11,30) === 20787`; `toDay(2026,2,30)` → null/invalid; `toDay(2024,2,29)` valid.
- `detectDateOrder(['03/04/2026','25/04/2026'])` → `{order:'DMY', ambiguous:false}`; `['04/25/2026']` → `{order:'MDY', ambiguous:false}`; `['03/04/2026']` → `{order:'DMY', ambiguous:true}`.
- `parseDate('2026-03-01T10:00:00Z')` → 20513; `parseDate('1 Mar 2026')` → 20513; `parseDate('March 1, 2026')` → 20513; `parseDate('03/01/2026','MDY')` → 20513; `parseDate('01/03/26','DMY')` → 20513.

**csv.test.ts**
- `parseCsv('a,b\n"x, y","he said ""hi"""\n')` → rows `[['a','b'],['x, y','he said "hi"']]`, delimiter `,`.
- `parseCsv('a;b\r\n1;2')` → delimiter `;`, rows `[['a','b'],['1','2']]`.
- BOM stripped; blank lines dropped; quoted newline kept inside field.

**importer.test.ts** (tiny.csv, today 20513)
- mapping: invoiceId→0, client→1, amount→2, currency→3, issued→4, due→5, paid→6.
- `dateOrder === 'DMY'`, `dateOrderAmbiguous === false`, `totalRows === 14`.
- `invoices.length === 10`; ids in order `A-1..A-6, B-1..B-4`; A-1 amount `1000`; B-4 amount `800`; A-6 `paid === undefined`.
- issues (exactly 4, in line order): line 12 action `skipped` message contains "Duplicate of line 2"; line 13 field `issued` `skipped`; line 14 field `amount` `skipped`; line 15 field `paid` `skipped` message "Paid date is before issue date.".
- `parseAmount`: `"1,234.56"`→1234.56; `"1.234,56"`→1234.56; `"€1 200"`→{1200, EUR}; `"1,50"`→1.5; `"12,345"`→12345; `"(300)"`→-300; `"abc"`→null.
- Inline CSV with missing due column (header `client,amount,issued` + row `X,100,2026-01-01`): issued = 20454, due = issued + 30 = **20484** (= toDay(2026,1,31)); exactly one `adjusted` issue for that row (plus the file-level "assumed USD" note, line 0).
- Inline row with paid date 2026-03-05 when today = 2026-03-01 → open + `adjusted` issue.
- Missing client column → `fatal` set, invoices empty.

**stats.test.ts** (from tiny.csv)
- `quantile([20,25,30,35,40],0.9) === 38`; `quantile([10,30],0.9) === 28`; `quantile([],0.5) === null`; `mad([30,30,30]) === 0`; `quantile([30,30,30],0.9) === 30`.
- Acme Studio: nPaid 5, confidence `low`, daysToPay `[20,25,30,35,40]`, median 30, p25 25, p75 35, p90 38, mad ≈ 7.413 (1.4826·5), daysLate `[-10,-5,0,5,10]`, medianDaysLate 0, onTimeRate 0.6, nOpen 1, openTotal `{USD:1000}`, paidTotal `{USD:5000}`, openShare `1000/6000 ≈ 0.1667`.
- Beta GmbH: nPaid 2, confidence `insufficient`, daysToPay `[10,30]`, median 20, p90 28, mad ≈ 14.826, daysLate `[-4,16]`, onTimeRate 0.5, nOpen 2, nOverdue 1, openTotal `{EUR:1300}`.
- pooledDaysToPay `[10,20,25,30,30,35,40]` (median 30, p90 37); pooledDaysLate `[-10,-5,-4,0,5,10,16]` (median 0, p90 ≈ 12.4).

**risk.test.ts** (today 20513)
| Invoice | daysPastDue | risk | band | basis | evidence (cN,cLate,gN,gLate) | expectedP50 | expectedP90 |
|---|---|---|---|---|---|---|---|
| A-6 | −11 | 23/56 ≈ **0.4107** | medium | client | 5,2,7,3 | 2026-03-12 (20524) | 2026-03-20 (20532) |
| B-3 | 26 | **1** | overdue | beyond | 0,0,0,0 | 2026-03-08 (20520) | 2026-03-22 (20534) |
| B-4 | −5 | **0.5** | medium | pooled | 0,0,6,3 | 2026-03-09 (20521) | 2026-03-19 (20531) |
Derivations: A-6 S_c = all 5 (≥ −11), k_c = 2; S_g = 7, k_g = 3 → (2 + 3·3/7)/(5+3) = 23/56; q50(S_c)=0 → due+0; q90 = 5+0.6·5 = 8 → due+8. B-4: client n=2 → ignored; S_g = [−5,−4,0,5,10,16], k_g=3 → p=(0+3·0.5)/3 = 0.5; q50 = 2.5 → floor(3.0) = 3 → 03-06+3 = 03-09; q90 = 10+0.5·6 = 13 → 03-19. B-3: S_g = {x ≥ 26} = ∅ → beyond → today+7, today+21.
Also: no-paid-history case (single open invoice, not due) → risk 0.5, basis beyond. `futureIssue` invoice → excluded.
Analysis order of `open`: B-3, B-4, A-6.

**forecast.test.ts** (today 20513)
- USD, startingCash 500, weeklyExpenses 400: likelyIn `[0,1000,0,0,0,0,0,0]`, cautiousIn `[0,0,1000,0,0,0,0,0]`, likelyBalance `[100,700,300,-100,-500,-900,-1300,-1700]`, cautiousBalance `[100,-300,300,-100,-500,-900,-1300,-1700]`, firstNegativeLikely 3, firstNegativeCautious 1, minLikely −1700, minCautious −1700, beyond 0/0, weeks[0].start 20513, weeks[7].start 20562.
- EUR, 0/0: likelyIn `[0,1300,0,0,0,0,0,0]`, cautiousIn `[0,0,800,500,0,0,0,0]`, firstNegative both null.
- GBP → null (no open GBP).

**messages.test.ts** (settings: senderName "Sam Rivera", paymentInstructions "", today 20513)
- `currentStage`: o=−5→null, −2→headsUp, 0→dueDay, 3→polite, 8→firm, 21→firm, 22→final.
- `fmtMoney(1000,'USD','en-US') === '$1,000.00'`; `fmtMoney(500,'EUR','en-GB') === '€500.00'`; `fmtMoney(500,'EUR','de-DE')` normalised `=== '500,00 €'`; `fmtDate(20524,'en-US') === 'Mar 12, 2026'`; `fmtDate(20524,'en-GB') === '12 Mar 2026'`.
- B-3, tone neutral, locale en-GB: currentStage `final`; statuses `past,past,past,past,current`; final step:
  - subject `Final reminder: invoice B-3 (€500.00)`
  - body `Hello Beta GmbH team,\n\nFinal reminder: invoice B-3 for €500.00 is 26 days overdue (due 3 Feb 2026). Please pay or reply with a confirmed payment date by 6 Mar 2026.\n\nKind regards,\nSam Rivera`
- A-6, tone friendly, locale en-US: currentStage null; headsUp step sendDate 20523, status upcoming; body `Hi Acme Studio team,\n\nJust a quick heads-up that invoice A-6 for $1,000.00 is due on Mar 12, 2026. If it's already scheduled, thank you — please ignore this note.\n\nThanks so much,\nSam Rivera`; polite step subject `Invoice A-6 is 3 days overdue`.
- With paymentInstructions "Pay via bank transfer to the account on the invoice." the body contains `\n\nPayment details: Pay via bank transfer to the account on the invoice.\n\n`.
- No template text (all 15) matches `/legal|lawyer|court|collection|interest|fee|penalt/i`.
- `mailtoHref` with email `a@b.example` starts with `mailto:a%40b.example?subject=` and contains `%0A`.

**sample.test.ts** (sample CSV, today 2026-11-30 = 20787)
- 43 invoices, 0 issues, 6 clients, 36 paid, 7 open, currencies `USD, EUR, GBP` present.
- Northwind Studio: nPaid 9, `ok`, median 29, p90 ≈ 30.2, onTimeRate ≈ 0.8889. Atlas Logistics: nPaid 8, median 48, onTimeRate 0, medianDaysLate 18. Lumen Apps: `low`, n 4. Pinecone Media: `insufficient`, n 2.
- Risk: INV-1040 ≈ 0.9174 high client; INV-1042 ≈ 0.2431 low client; INV-1043 ≈ 0.7273 high client; INV-1039 overdue pooled; INV-1036 overdue beyond; INV-1038 overdue pooled; INV-1041 overdue pooled.
- Forecast USD 2000/3000: likelyIn `[1200,9700,4800,0,0,0,0,0]`, cautiousIn `[0,8800,0,0,6900,0,0,0]`, cautiousBalance[0] = −1000, firstNegativeCautious 0, firstNegativeLikely 5.

### 9.3 Manual QA checklist (desktop 1440×900 Chrome + Firefox; mobile 390×844 devtools + one real phone if possible)
1. Landing visible, "Try sample data" obvious, no console errors, no network requests after load (DevTools Network, filter Fetch/XHR = 0).
2. Sample → dashboard in < 1 s; 3D intro plays once (~2.6 s); hourglasses centred and unobstructed; Pinecone glass visibly frosted; Atlas sand coral; Northwind sand gold.
3. Hover hourglass → tooltip; click → drawer opens, scene shifts left, focus on heading; Esc closes and focus returns.
4. Keyboard only: Tab through header, tabs (arrow keys), client rows (Enter opens drawer), tone radios, Copy button. Focus ring always visible.
5. Invoice INV-1036: ladder current = Final; Copy puts text in clipboard; "Open in email" opens mail client with subject/body.
6. Change tone and locale (de-DE) → amounts/dates reformat; text stays English.
7. Forecast: change expenses → chart/summary update; set currency EUR → single invoice forecast.
8. Upload tests/fixtures/tiny.csv → 10 invoices, report lists 4 skipped rows with correct line numbers. Upload a file with no client column → fatal message on landing.
9. Ambiguous-date CSV → banner + switch works.
10. `?lite=1` and 3D toggle → fallback shelf; DevTools "Emulate prefers-reduced-motion" → no intro, static scene.
11. 390px: no horizontal scroll; bottom sheet tabs work; drawer full-screen; scene visible at top; fps acceptable (Performance panel ~60fps, CPU 4× throttle still usable).
12. Contrast spot-check with DevTools (≥ 4.5:1); Lighthouse accessibility ≥ 95.
13. `npm run build && npm run preview` → works from a sub-path (relative base).
14. Search UI for alcohol-like imagery: none.

---

## 10. Build & deploy

### 10.1 package.json
```json
{
  "name": "duewise", "version": "1.0.0", "private": true, "type": "module", "license": "MIT",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": { "three": "latest at install", "@fontsource-variable/fraunces": "latest", "@fontsource-variable/manrope": "latest" },
  "devDependencies": { "typescript": "^5", "vite": "latest", "vitest": "latest", "@types/three": "matching three" }
}
```
Install with `npm i three @fontsource-variable/fraunces @fontsource-variable/manrope && npm i -D typescript vite vitest @types/three`; commit the lockfile. Import three addons from `three/examples/jsm/...` (RoomEnvironment, OrbitControls, CSS2DRenderer). If `RoomEnvironment` constructor signature differs in the installed version, call it without arguments.

### 10.2 vite.config.ts
```ts
import { defineConfig } from 'vite';
export default defineConfig({
  base: process.env.BASE_PATH ?? './',
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
```
(use `/// <reference types="vitest/config" />` or `defineConfig` from `vitest/config` if types complain.) 3D must be a separate chunk (verify `dist/assets/scene3d-*.js` exists).
`.github/workflows/deploy.yml`: on push to `main`: checkout → setup-node 20 → `npm ci` → `npm test` → `npm run build` → `actions/upload-pages-artifact@v3` (path dist) → `actions/deploy-pages@v4`; permissions `pages: write, id-token: write`. README tells the user to set Settings → Pages → Source: GitHub Actions.

### 10.3 README.md outline (short, skimmable)
1. **DueWise** — one-line pitch + live demo link placeholder + screenshot placeholder.
2. **What it does** (4 bullets: real payment patterns with n and confidence; late-risk for open invoices; cash forecast as a likely/cautious range; ready-to-send follow-up ladder).
3. **Try it in 10 seconds** (open link → "Try sample data").
4. **Privacy**: everything runs in the browser; no uploads, no accounts, no API keys, no network calls after load; settings (not invoices) stored in localStorage.
5. **CSV format** (column table from §4.2, date handling).
6. **How the numbers work** (5 lines: days-to-pay, median/p90/MAD, confidence by n, conditional survival risk with shrinkage toward all-client history, p50/p90 receipt dates; limitations: small samples, past behaviour may not predict future, no FX conversion).
7. **Run locally** (`npm ci`, `npm run dev`, `npm test`, `npm run build`).
8. **Deploy to GitHub Pages**.
9. **Similar tools**: "Invoice-reminder tools such as Chasivo, LatePay, RemindFox and PayChasers already exist and do automated chasing well. DueWise takes a different angle: no account and no data leaving the browser, statistics that show their sample size and confidence, a cash forecast as a range, and a 3D view of client payment behaviour." (No "first"/"only"/"unique" claims anywhere.)
10. **AI-assisted development and third-party libraries disclosure**: built with AI coding assistance (Anthropic Claude) for design, code and tests, reviewed and directed by the author; the app itself uses no AI/LLM at runtime (deterministic statistics and templates). Libraries: three.js (MIT), Vite (MIT), Vitest (MIT), TypeScript (Apache-2.0), Fraunces & Manrope fonts via Fontsource (SIL OFL 1.1). Sample data is fictional (example.com-style domains).
11. **License**: MIT.

### 10.4 LICENSE
Standard MIT text, `Copyright (c) 2026 Md. Shahariar Bin Sharif`.

---

## 11. Implementation order & checkpoints

| # | Step | Checkpoint |
|---|---|---|
| 1 | Scaffold: package.json, tsconfig, vite.config, index.html, main.ts stub, styles/tokens.css, .gitignore, LICENSE | `npm run build` passes; `npm run dev` shows gradient page |
| 2 | engine/dates.ts, csv.ts + tests | `npm test` green for dates/csv |
| 3 | importer.ts + tiny.csv fixture + tests | importer tests green |
| 4 | stats.ts, risk.ts, forecast.ts, analyze.ts + tests | stats/risk/forecast tests green (exact numbers §9.2) |
| 5 | format.ts, messages.ts + tests; data/sample + sample.test | **all tests green** — engine frozen |
| 6 | UI: landing, shell, header, clientList, invoiceList, drawer, ladderView, forecastPanel/chart, settings, toast, importReport, fallbackShelf (lite mode first, scene host shows shelf) | build passes; full flow works with sample in lite mode; keyboard path works |
| 7 | scene: capability, textures, hourglass, layout, scene3d (static, no intro) lazy-loaded | separate chunk in dist; scene renders, hover/click/highlight work |
| 8 | intro timeline, grains, coins, reduced-motion, adaptive quality, dispose, drawer view-offset | QA items 2, 3, 10 |
| 9 | Mobile layout + a11y polish | QA items 4, 11, 12 |
| 10 | README, deploy workflow, final `npm test && npm run build` | QA 13; repo ready |

**Cut list if behind schedule (cut in this order):** strip plot in client drawer → adaptive quality → falling grains → coin drop animation → OrbitControls (keep fixed camera + sway) → ambiguous-date banner (keep auto detection). Never cut: engine tests, sample button, uncertainty labels, forecast range, ladder copy, fallback shelf, reduced-motion handling.
