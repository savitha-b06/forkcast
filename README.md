# Forkcast

**Eat what you bought, waste nothing — an AI kitchen copilot that learns how you actually eat.**

Forkcast tracks your pantry with color-coded freshness, ingests grocery receipts (pasted email or photo), generates meals that fit your remaining macro budget while rescuing whatever expires first, and distills every action you take into an "Eater Profile" that makes the next suggestion smarter.

## Stack

- **Next.js** (App Router, TypeScript) + **Tailwind CSS v4** — mobile-first, designed for a phone in the kitchen
- **Zustand** — single client store (one source of truth)
- **IndexedDB** via `idb` — local-first persistence, append-only event log
- **Anthropic API** (`@anthropic-ai/sdk`) — called only from server-side route handlers; Claude Sonnet for meal generation, Claude Haiku for receipt parsing and profile distillation

## Run it locally

```bash
npm install
```

Create `.env.local` in the project root (see `.env.example`):

```
ANTHROPIC_API_KEY=your_key_here
```

Get a key at [console.anthropic.com](https://console.anthropic.com/). The key stays on the server — it is never sent to the browser.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) (best at phone width — try responsive mode at 390px). Tap **Load sample pantry** to demo every screen immediately.

### Acceptance checks

With the dev server running:

```bash
node scripts/acceptance.mjs        # UI + persistence + error-handling checks
node scripts/acceptance.mjs --ai   # also exercises the AI flows (uses your API key)
```

## Features

- **Pantry** — sorted by days-to-expiry with color-coded freshness; every item resolves via **Used it** / **Tossed it** (that two-button pattern builds the waste dataset). AI assigns default shelf lives when you skip the expiry date.
- **Receipt ingestion** — paste an Instacart/H-E-B/Amazon Fresh email or upload a receipt photo; every parsed row is reviewed and editable before anything is saved.
- **Macro budget** — a manual "what's left today" card (Cronometer/MyFitnessPal sync planned); cooked meals auto-deduct.
- **Meal generation** — exactly 3 meals fitting your pantry, budget, selected must-use items, and optimization mode, each with a `whyThisMeal` explanation. One-tap **Rescue mode** cooks everything expiring within 2 days.
- **Stats** — estimated money saved, items rescued, waste rate, and a 4-week trend.
- **Eater Profile** — Haiku periodically rewrites a profile of your tastes, effort tolerance, learned real shelf lives, and waste risks from the event log; it is injected into every meal prompt.
- **Extras** — barcode entry via Open Food Facts, AI weekly digest.

## Deploy to Vercel

1. Push this repo to GitHub and import it at [vercel.com/new](https://vercel.com/new).
2. In the import screen (or later under **Project → Settings → Environment Variables**), add `ANTHROPIC_API_KEY` with your key.
3. Click **Deploy** — no code changes needed. All data stays in each visitor's browser (IndexedDB); the only server calls are the AI routes.
