# DueWise

**See when each client really pays, which open invoices will slip, and when the cash actually lands — privately, in your browser.**

Live demo: https://shahriarsharif406.github.io/duewise/

_Screenshot: add `docs/screenshot.png` and link it here_

## What it does

- **Real payment patterns.** For each client: median days to pay, 9-in-10 range, spread and on-time rate, always shown with the number of paid invoices (n) and a confidence label.
- **Late-risk for open invoices.** Each open invoice gets a risk band and a "likely by / cautious by" date range, based on how similar invoices were paid before.
- **Cash forecast as a range.** Eight weeks, likely versus cautious, with optional starting cash and weekly expenses.
- **Follow-up ladder.** Five ready-to-copy reminder messages per invoice (heads-up, due day, polite, firm, final) in three tones, with a copy button and an "Open in email" link.

Each client is drawn as a glass hourglass: sand that has fallen is money already paid, sand still in the top bulb is money still open, sand colour shows how late they usually pay, and frosted glass means too little data. A flat 2D "lite" view is used when WebGL is unavailable.

## Try it in 10 seconds

Open the app and press **Try sample data**.

## Privacy

Everything runs in your browser. No uploads, no accounts, no API keys, no network calls after the page has loaded. Your settings (name, tone, locale and similar) are stored in `localStorage`; invoice data is never stored.

## CSV format

The top row holds the headers; names are matched loosely. Comma, semicolon or tab separated. Maximum 5 MB or 5,000 rows.

| Field | Required | Accepted header names |
|---|---|---|
| Client | yes | client, client name, customer, company, bill to, payer, account |
| Amount | yes | amount, total, amount due, invoice amount, value, sum |
| Issue date | yes | issued, issue date, invoice date, date, created |
| Due date | no (default: issue date + payment terms) | due, due date, payment due |
| Paid date | no (empty = open) | paid, paid date, date paid, payment date, settled |
| Currency | no (symbol or USD assumed) | currency, ccy, currency code |
| Invoice ID | no | invoice, invoice no, invoice number, number, id, ref |
| Email | no | email, client email, billing email |
| Contact | no | contact, contact name, attention |

Dates: `2026-03-01`, `01/03/2026`, `1 Mar 2026`, `March 1, 2026`. Slash dates are read as DD/MM/YYYY or MM/DD/YYYY by detection, and you are warned when the file is ambiguous. Credit notes (zero or negative amounts), duplicates and invalid rows are skipped and listed in the import report.

## How the numbers work

- **Days to pay** = paid date minus issue date, per client. Shown as median, 90th percentile and a scaled median absolute deviation (spread).
- **Confidence** depends on the number of paid invoices: none (0), too little (1-2), low (3-5), solid (6 or more). Clients with fewer than 3 paid invoices use the combined history of all clients.
- **Late risk** is a conditional empirical estimate: among past invoices that were still unpaid at this point relative to their due date, how many ended up late, shrunk toward all-client history so small samples do not look overconfident.
- **Expected dates** are the median (likely) and 90th percentile (cautious) of that same conditional set, never a single date.
- **Limitations.** Small samples are noisy, past behaviour may not predict the future, and there is no currency conversion (forecasts are per currency).

## Run locally

```bash
npm ci
npm run dev      # development server
npm test         # engine unit tests
npm run build    # type-check + production build
```

## Deploy to GitHub Pages

Push to `main`. In the repository go to **Settings → Pages → Source: GitHub Actions**. The included workflow runs the tests, builds with a relative base path and publishes `dist`.

## Similar tools

Invoice-reminder tools such as Chasivo, LatePay, RemindFox and PayChasers already exist and do automated chasing well. DueWise takes a different angle: no account and no data leaving the browser, statistics that show their sample size and confidence, a cash forecast as a range, and a 3D view of client payment behaviour.

## AI-assisted development and third-party libraries

Built with AI coding assistance (Anthropic Claude) for design, code and tests, reviewed and directed by the author. The app itself uses no AI or LLM at runtime: it is deterministic statistics and message templates.

Libraries: three.js (MIT), Vite (MIT), Vitest (MIT), TypeScript (Apache-2.0), Fraunces and Manrope fonts via Fontsource (SIL OFL 1.1). Sample data is fictional (example.com-style domains).

## License

MIT. See `LICENSE`.
