# DueWise — Devpost copy

**Tagline:** See when your clients will really pay — a private, in-browser late-invoice desk.

## Inspiration
Freelancers and small agencies do not lose money because invoices are unpaid forever. They lose it because they cannot tell *which* invoices will slip, by how long, and when the cash will land. We wanted a calm desk where that is visible at a glance.

## What it does
Load an invoice CSV (or try the sample). Each client becomes a tower of metal coins on a desk: gold for clients who pay on time, shading to copper and coral for slow payers, and silver under glass when there is too little history to say anything honestly.
- Per-client payment pattern: typical days late, on-time rate, and how many invoices the numbers rest on.
- Expected receipt date for each open invoice, with a likely and a cautious date.
- An 8-week cash forecast shown as a range, not a single false-precise number.
- A ladder of follow-up messages (5 stages x 3 tones) ready to copy. No legal threats, no fee wording.

## How we built it
TypeScript + Vite + three.js, all procedural (no downloaded assets). A pure-function engine computes per-client medians, spread, and a late-risk estimate that shrinks toward the all-client history when a client has few invoices. Everything runs in the browser: no account, no upload, no network calls at runtime, and no AI at runtime. The 3D scene lazy-loads, with a 2D fallback for devices without WebGL and reduced-motion support. 50 automated tests.

## Challenges
Being honest about small samples (we show n and a confidence label instead of faking certainty), and making a realistic 3D scene that stays light enough to load fast and never covers the data.

## Accomplishments
A working, deployed tool with a clear honesty rule: if there is not enough data, it says so.

## What we learned
Uncertainty is a feature. Showing a range builds more trust than a single confident date.

## What's next
Recurring-invoice awareness, exporting the follow-up ladder, and optional accounting-tool imports.

## Competitors (honest note)
Late-payment reminder tools already exist (e.g. Chasivo, LatePay, RemindFox, PayChasers, PayPrompt) and some accounting suites offer payment predictions. DueWise is not the first; its focus is no-account/private-by-design analysis, uncertainty shown openly, and a range-based cash forecast.

## AI and third-party disclosure
Built with AI assistance (Claude by Anthropic) for planning, coding and design. The shipped app uses no AI at runtime. Libraries: three.js, Vite, TypeScript, Vitest, Fraunces and Manrope fonts (@fontsource), all open source.

## Built with
typescript, vite, three.js, vitest, github-pages, css

## Links
Live: https://shahriarsharif406.github.io/duewise/
Code: https://github.com/shahriarsharif406/duewise
