# หารกัน · HarnKan

**Live:** https://harnkan-ten.vercel.app · **[Live Interactive Demo (`/demo`)](https://harnkan-ten.vercel.app/demo)** · **[▶ Watch 16s Feature Showcase (1920×1080)](docs/demo/harnkan-showcase.mp4)**

Real-time trip expense splitting built for Thai groups. Friends add expenses from their own phones, see live updates, settle with the **fewest possible transfers**, pay via pre-filled EMVCo PromptPay QR, and upload Thai bank slips for automatic matching—confirmed by the receiver with one tap.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/03-expenses.png" width="200" alt="Expense list"><br><sub>Expenses, live for everyone</sub></td>
    <td align="center"><img src="docs/screenshots/04-add-expense.png" width="200" alt="Adding an expense split by weight"><br><sub>Equal, weighted, or exact splits</sub></td>
    <td align="center"><img src="docs/screenshots/05-settle.png" width="200" alt="Settlement: who pays whom"><br><sub>Fewest-transfers settlement</sub></td>
    <td align="center"><img src="docs/screenshots/06-promptpay-qr.png" width="200" alt="PromptPay QR with the amount filled in"><br><sub>Pre-filled PromptPay QR</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/07-slip-read.png" width="200" alt="A transfer slip read by AI and checked against the amount owed"><br><sub>Slip read and matched</sub></td>
    <td align="center"><img src="docs/screenshots/08-confirm.png" width="200" alt="The receiver confirms the money arrived"><br><sub>One-tap receiver confirmation</sub></td>
    <td align="center"><img src="docs/screenshots/09-members.png" width="200" alt="Invite link and QR, with members and their balances"><br><sub>Invite link, QR, and trip controls</sub></td>
    <td align="center"><img src="docs/screenshots/10-conflict.png" width="200" alt="Two people edited the same expense: pick which version to keep"><br><sub>Versioned edit conflict picker</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/12-demo.png" width="200" alt="Client-only interactive demo trip"><br><sub>Client-only /demo sandbox</sub></td>
    <td colspan="3" align="center"><img src="docs/screenshots/11-desktop.png" width="620" alt="Wide screens: the expense list beside the settlement"><br><sub>Desktop split layout: expenses beside settlement</sub></td>
  </tr>
</table>

> Screenshots are generated from fictional demo trips by [`e2e/screenshots.spec.ts`](e2e/screenshots.spec.ts).

## What it does

- **Guest-first with optional Google sync:** Join via invite link or QR with a nickname (Supabase anonymous auth). In `/settings`, optionally link Google (`linkIdentity` or `/api/merge-guest` via `merge_guest`) and save default nickname, PromptPay ID, and slip payee name (`public.profiles`, owner-only RLS).
- **Exact satang math & minimal transfers:** Equal, weighted, or exact splits in integer satang using largest-remainder rounding ([`split.ts`](src/lib/core/split.ts)). Debt simplification ([`settle.ts`](src/lib/core/settle.ts)) finds the exact minimum transfer count (`n − k`) via subset DP (`O(2ⁿ·n)` for `n ≤ 16`, greedy above), verified against brute force on 300 random groups.
- **Realtime & conflict-safe:** Supabase Realtime (`postgres_changes`) keeps phones in sync; version numbers catch concurrent edits and show a side-by-side picker instead of overwriting.
- **Offline PWA:** Service worker + IndexedDB snapshot and ordered outbox ([`store.ts`](src/lib/trip/store.ts), [`outbox.ts`](src/lib/trip/outbox.ts)) queue offline changes with idempotent client UUIDs.
- **PromptPay & LINE share:** EMVCo QR payloads tested field-by-field against `promptpay-qr`, plus one-tap settlement summaries to LINE or the OS share sheet.

## Slip reading

```text
slip image ─▶ @harnkan/slip-reader (Gemini Vision / tesseract.js OCR)
           ─▶ matchSlip(slip, outstanding transfers) ─▶ auto-tick / needs review
```

Shared workspace package [`packages/slip-reader`](packages/slip-reader) (contract shared with [SlipJot](https://github.com/Vector033/SlipJot)) extracts amount, Buddhist-era date, receiver name, masked account, and reference. [`slip-match.ts`](src/lib/core/slip-match.ts) matches to the exact satang, compares Thai consonant-skeleton names or PromptPay last-4 digits, checks trip-window timestamps, and rejects reused references.

**Eval (`npm run eval:match`, 60 synthetic slips across 5 bank layouts, local OCR):**

| Scenario | Result | Scenario | Result |
|---|---|---|---|
| Right person (payee name set) → auto-tick | **92%** | Wrong amount → false tick | **0%** |
| Right person (nickname only) → auto-tick | **92%** | Wrong person / wrong member → false tick | **0%** |

## Architecture & Edge Performance

```mermaid
flowchart LR
  User["Mobile / Desktop Browser<br/>PWA + IndexedDB Outbox"] -->|Live Trips| App["Next.js 16 App Router<br/>(Vercel sin1)"]
  User -->|"/demo (Client-Only)"| Demo["DemoTripStore<br/>(Zero DB / Zero Auth)"]
  App -->|"RLS + Realtime + RPCs"| Supa["Supabase Postgres<br/>(Singapore · public + private)"]
  App -->|"/api/slips (RAM only)"| Slip["@harnkan/slip-reader<br/>(Gemini Vision / Local OCR)"]
  Cron["Vercel Cron (0 2 */3 * *) +<br/>GitHub Actions (0 3 */3 * *)"] -->|"/api/cron/keepalive<br/>(CRON_SECRET)"| Supa
  Monitor["Public Liveness<br/>/api/health (s-maxage=60)"] --> Supa
```

| Layer | Implementation |
|---|---|
| **Edge & Split CSP** | Public pages (`/`, `/demo`, `/privacy`) are statically cached at Vercel Edge (`sin1`) with baseline CSP (`next.config.ts`, plus explicit `tesseract.js` tracing). Dynamic/authenticated routes (`/t/*`, `/join/*`, `/settings/*`) enforce per-request nonce CSP (`'strict-dynamic'`) in [`src/proxy.ts`](src/proxy.ts). |
| **Crawler & Bot Defense** | [`src/app/robots.ts`](src/app/robots.ts) blocks AI scrapers (`GPTBot`, `ClaudeBot`, `Bytespider`, `Google-Extended`, etc.) and private routes (`/t/`, `/join/`, `/settings`, `/api/`). Preview deploys send `X-Robots-Tag: noindex, nofollow`, paired with Vercel Edge Firewall bot protection. |
| **Always-On Reliability** | Dual-layer 3-day keep-alive (`vercel.json` `0 2 */3 * *` + [`.github/workflows/keepalive.yml`](.github/workflows/keepalive.yml) `0 3 */3 * *` calling `/api/cron/keepalive` with `CRON_SECRET` `timingSafeEqual` → `keepalive_ping()`) prevents Supabase Free Tier 7-day pauses. `/api/health` is edge-cached (`s-maxage=60, stale-while-revalidate=300`), and [`/demo`](src/app/demo/page.tsx) runs [`DemoTripStore`](src/lib/trip/demo-store.ts) offline in-browser. |
| **Data & Offline Sync** | Postgres migrations (`supabase/migrations/`) with RLS, `private` helpers, `security definer` RPCs, filtered Realtime refetch, and IndexedDB coalesced outbox. |

## Security & PDPA

- **Database & Trip Boundaries:** Postgres RLS + `private` helpers + `security definer` RPCs enforce 7-day expiring invites, trip lock/link rotation/member ban, owner approval for name claims, owner-only PromptPay edits, and receiver-only payment confirmation.
- **API & Anti-Replay:** Mutations validate `Sec-Fetch-Site` + canonical `Origin` ([`api-guard.ts`](src/lib/api-guard.ts)) and rate-limit via `note_api_action` (`/api/slips/record` 30/hr, `/api/merge-guest` 10/hr, `/api/account/erase` 5/hr; slip reads 20/hr, trip creates 20/day). Only the server (`SUPABASE_SECRET_KEY` → `record_slip_payment`) can mark slip-backed payments; 15-minute HMAC claim tokens carry a single-use `jti` UUID PK (`SLIP_CLAIM_SECRET`).
- **Web & Prompt-Injection Guard:** HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin`, `productionBrowserSourceMaps: false`, `noindex, nofollow` + invite-code format validation on `/join/[code]` and `/t/[id]`. Gemini Vision treats slip text and QR memos strictly as untrusted data and rejects non-slip images (`422`).
- **PDPA & Subprocessors:** Slip images stay in RAM only (client re-encoded ≤2000 px to drop EXIF, ≤4 MB, magic-byte & 25 MP checked), storing only summary fields + salted SHA-256 reference hash ([`privacy.ts`](src/lib/core/privacy.ts)). `/settings` offers two-step erasure (`POST /api/account/erase` → `erase_harnkan_user`), wiping owned trips and member PII while preserving group totals, shared `auth.users`, `trip_bans`, and 24h rate limits. Subprocessors (Vercel, Supabase Singapore, Google Gemini Vision & OAuth) are documented at `/privacy`.
- **Honest limits:** HarnKan reads slips without bank API verification (the receiver always confirms); Gemini free tier may retain inputs (use a paid key or unset it for local OCR); anonymous auth relies on Supabase per-IP limits; clearing browser data drops unlinked guest sessions.

## Run, Deploy & Env

```bash
npm install && npm run db:start            # local Supabase on ports 544xx (Node 24+, Docker)
cp .env.example .env.local                 # paste NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY from `supabase status -o env`
npm run dev
```

Production deploys (`vercel.json` `sin1`, auto-deployed from `main`) push DB & auth config (`npx supabase db push --remote` + `npx supabase config push --workdir deploy --remote=<ref>`) with:

- **Required env:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `SLIP_CLAIM_SECRET`
- **Optional env:** `GEMINI_API_KEY` (otherwise falls back to local `tesseract.js` OCR), `NEXT_PUBLIC_GOOGLE_AUTH` (`true` once Google OAuth + `https://<ref>.supabase.co/auth/v1/callback` are configured)

## Tests

| Command | Scope |
|---|---|
| `npm test` | **152 unit tests** (split rounding, settlement DP vs brute force, PromptPay EMVCo, slip matching, outbox conflicts, slip-reader parsers, API guards, keepalive) |
| `npm run test:db` | Postgres RLS, RPCs, version conflicts, split validation, payment roles, rate limits, PDPA erasure |
| `npm run test:e2e` | Playwright 2-browser realtime sync, edit conflict, offline queue, slip auto-tick, `/demo`, Google OAuth redirect, plus PWA offline (`npm run build && E2E_PROD=1 npx playwright test pwa`) |
| `npm run eval:match` | 60-slip matching eval (92% auto-match, 0% false-tick; private real-slip path via `EVAL_DIR=eval/slips-private`) |
| `E2E_BASE_URL=… npx playwright test live` | Smoke test against deployed production |
