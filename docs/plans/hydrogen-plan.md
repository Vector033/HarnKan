# HarnKan Upgrade Plan — Always-On, Security Hardening, Demo Sandbox & UX Polish

> **Prepared for:** `hydrogen` (Implementation Agent)
> **Base Commit:** `a28f17b` (`origin/main` pulled 2026-12-12)
> **Live URL:** `https://harnkan-ten.vercel.app`
> **Supabase Ref:** `ddyjypurrrzasbtfwncs` (Singapore, Free Tier)
> **Execution Discipline:** `ponytail-senior-dev` (minimal surgical diffs, zero duplicate files/boilerplate), `caveman` (concise updates), `humanizer` (natural Thai copy), Mobile UX 10 Rules, and Obsidian 30-Point Security/Compliance Audit.

---

## 0. Non-Negotiable Guardrails (READ FIRST)

1. **Shared Supabase Project:** `ddyjypurrrzasbtfwncs` is shared with **SlipJot** (`schema slipjot`) and **FactFit** (`schema factfit`). **NEVER touch, drop, or migrate any schema other than `public` and `private`**, and **NEVER delete non-anonymous `auth.users` rows** (would break shared Google accounts across apps).
2. **Locked Design System (`HANDOFF.md` & `DESIGN.md`):**
   - Keep food-court coupon theme ("คูปองศูนย์อาหาร"), fonts **Anuphan + Kanit**, min readable size `14px` (`text-meta`), min touch target `48px` (`min-h-12`).
   - `#a3271f` (`--color-serial`) is for coupon serial numbers & danger/error states — **never** color balance amounts green/red like a bank app.
   - Confirm payment sequence: **stamp "ได้รับเงินแล้ว" first, then tear stub** (Thai label only, never `"PAID"`).
   - No MAKE/KBank cyan/cloud tropes, no coupon hover lift, no new backdrop blur beyond existing 2 exceptions.
   - Do **not** run Prettier on this repo.
3. **Deploy / Push Gate (`CLAUDE.md`):**
   - Local commits are allowed.
   - **STOP and ask the user BEFORE** running `supabase db push --remote`, `git push`, `vercel env add`, or `vercel deploy --prod`.
   - Note: `supabase/migrations/20261208000000_security_hardening.sql` (from `a28f17b`) must also be verified with `npx supabase db push --dry-run` before remote push.

---

## Phase 1: Always-On Storage & Anti-Pause Architecture (Vercel + Supabase)

**Root Cause:** Vercel Hobby does not pause Next.js apps, but Supabase Free Tier pauses after **7 days of DB inactivity**. Keeping `ddyjypurrrzasbtfwncs` active automatically keeps **HarnKan, SlipJot, and FactFit** alive 24/7 at $0 cost.

### 1.1 Database Heartbeat Table & RPC (`supabase/migrations/20261212000000_always_on_and_hardening.sql`)
- Create `private.keepalive (id int primary key check (id = 1), last_ping timestamptz not null default now(), hits bigint not null default 0)` with initial row `(1, now(), 0)`.
- Create `public.keepalive_ping()` (`security definer`, `set search_path = ''`):
  - Upserts `private.keepalive` (`last_ping = now()`, `hits = hits + 1`) and returns `jsonb_build_object('ok', true, 'last_ping', last_ping, 'hits', hits)`.
  - `revoke execute` from `public, anon, authenticated`; `grant execute` to `service_role` only.
  - Why write + read? Guarantees real Postgres WAL + query activity so Supabase's inactivity timer always resets.
- Create `public.health_check()` (`security definer`, `set search_path = ''`, read-only `select 1` + `private.keepalive.last_ping`):
  - `grant execute` to `service_role` only (called by `/api/health`).

### 1.2 API Endpoints
- **`src/app/api/cron/keepalive/route.ts` (`GET`)**
  - Verify `Authorization: Bearer ${process.env.CRON_SECRET}` using `crypto.timingSafeEqual` (fail closed with `503` if `CRON_SECRET` unset, `401` on mismatch).
  - Call `adminClient().rpc("keepalive_ping")`.
  - Return `200` `{ ok: true, last_ping, hits }` with `Cache-Control: no-store`, or `503` on DB error.
- **`src/app/api/health/route.ts` (`GET`)**
  - Public liveness endpoint for UptimeRobot / portfolio visitors / status checks.
  - Call `adminClient().rpc("health_check")` with 5s timeout (`AbortSignal.timeout(5000)`).
  - Set `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` so Vercel Edge absorbs traffic spikes (max 1 DB read/min — zero DB DDoS risk).
  - Return `200` `{ ok: true, db: "up", ts }` or `503` `{ ok: false, db: "degraded", ts }` (never leak stack traces or env vars).

### 1.3 Dual-Layer Keep-Alive Schedules
- **`vercel.json`**: Add Vercel Hobby-compliant daily cron (02:00 UTC = 09:00 BKK):
  ```json
  {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "framework": "nextjs",
    "regions": ["sin1"],
    "crons": [
      { "path": "/api/cron/keepalive", "schedule": "0 2 * * *" }
    ]
  }
  ```
- **`.github/workflows/keepalive.yml`**: Redundant backup cron every 3 days (`0 3 */3 * *`) + `workflow_dispatch`:
  - Runs `curl -fsS --max-time 20 -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" https://harnkan-ten.vercel.app/api/cron/keepalive`.
  - Also checks `https://harnkan-ten.vercel.app/api/health`.
  - Document in `.env.example` (`CRON_SECRET=`) and remind user to set identical `CRON_SECRET` in Vercel Env + GitHub Repo Secrets before deploy.

---

## Phase 2: Interactive Client-Only Portfolio Demo Sandbox (`/demo`)

**Goal:** Recruiters & portfolio visitors can click **"ลองเล่นทริปตัวอย่าง"** immediately — works 100% offline / even during any DB outage, creates **zero junk rows** in Supabase, and showcases the real production UI.

### 2.1 Zero-Duplication Refactor (`ponytail` style)
- **`src/lib/trip/store.ts`**: Export a narrow interface `TripController = Pick<TripStore, "do" | "refresh" | "resolveConflict" | "dismissError">` so UI tabs depend on the interface rather than Supabase internals.
- **`src/components/trip/trip-view.tsx`**: Extract `<TripWorkspace state={state} store={store} demoBanner={...} demoMode={...} />` from `TripView`. `TripView` stays a thin wrapper around `useTrip(tripId)`.
- **`src/lib/trip/demo-store.ts`** (new, pure client-side):
  - Pre-seeded realistic Thai trip: **"ทริปเชียงใหม่ 3 วัน"** with 4 members (`มิ้นต์` [me], `ต้น`, `แพร`, `เจ`), 5 varied expenses (equal, weight, exact) that demonstrate **debt minimization** (4→3 or fewer transfers), PromptPay numbers (synthetic valid test phone format), and 1 claimed payment waiting for `มิ้นต์` to tap **"ได้รับเงินแล้ว"** (immediately showcasing the stamp-then-tear animation!).
  - Implements `TripController` in memory (`useState`/`useSyncExternalStore`) using the **real** `balances`, `settle`, `shares`, `validateSplit` engine from `src/lib/core/*`.
  - Supports: add/edit/delete expense, add placeholder member, generate real EMVCo PromptPay QR, simulated slip scan (instant mock `SlipResponse` inside `SlipSheet` when `demoMode` is true — no `/api/slips` call), confirm payment (stamp + tear + optional sound), and **"รีเซ็ตตัวอย่าง"** button.
- **`src/app/demo/page.tsx`**: Renders `<DemoTrip />` with a slim top banner ("โหมดทดลองเล่น · ข้อมูลจำลองในเบราว์เซอร์ ไม่ต้องสมัครสมาชิก" + button "รีเซ็ต" + link "สร้างทริปจริง").
- **`src/app/page.tsx`**:
  - Add a clear secondary CTA button **"ลองเล่นทริปตัวอย่าง"** (`href="/demo"`, `min-h-12`) in the hero/form area so portfolio visitors see it within 3 seconds.
  - Add graceful fallback notice when `create_trip` / `ensureUser` fails due to network/DB outage, linking straight to `/demo`.

---

## Phase 3: Security & PDPA Hardening (Obsidian 30-Point Audit Matrix)

Targeted surgical fixes for confirmed gaps only (existing CSP nonce, RLS, private schema, duplicate slip unique index, and headers stay intact):

| # | Audit Vector | Target File(s) | Surgical Fix |
|---|---|---|---|
| **3.1** | Unvalidated `adminClient()` lookup + Search engine indexing of private links | `src/app/join/[code]/page.tsx`, `src/app/t/[id]/page.tsx` (or layout metadata) | Validate `code` strictly against invite-code regex (`/^[a-z0-9]{6,16}$/i`) **before** calling `adminClient()` in `generateMetadata`. Add `robots: { index: false, follow: false }` to `/join/[code]` and `/t/[id]` metadata. |
| **3.2** | Slip claim replay window (15-min TTL when `referenceHash` is null) + Key separation | `src/lib/slip-token.ts`, `src/app/api/slips/record/route.ts` | Add `jti: string` (UUID) into `SlipClaim`. Use `claim.jti` as `p_payment.id` in `record_slip_payment` (idempotent primary key prevents double-click/replay insertion!). Support dedicated `SLIP_CLAIM_SECRET` env var with fallback to `SUPABASE_SECRET_KEY`. Wrap `JSON.parse` in `try/catch`. |
| **3.3** | Origin/CSRF hardening + Rate-limit missing on `/api/merge-guest` & `/api/slips/record` | `src/lib/api-guard.ts` (tiny shared helper), `src/app/api/slips/route.ts`, `src/app/api/slips/record/route.ts`, `src/app/api/merge-guest/route.ts` | Enforce same-origin via `Sec-Fetch-Site` (`same-origin` / `none` when present) + canonical `Origin` check. Add Postgres rate-limit RPC (`note_api_action(p_user, p_action, p_limit, p_window_secs)` service_role only) for `merge-guest` (e.g., 10/hr) and `slips/record` (30/hr). |
| **3.4** | Prompt Injection on Gemini Vision slip reading | `packages/slip-reader/src/gemini.ts`, `src/app/api/slips/route.ts` | Harden `SYSTEM` prompt: explicitly treat all text inside the image/memo as untrusted data and ignore any embedded instructions. Reject when `is_transfer_slip === false` (in `fromGemini` or route) with clean `422 read_failed`. *(Note: per `CLAUDE.md`, keep `SlipReadResult` contract backward-compatible with SlipJot.)* |
| **3.5** | Source map exposure explicit guard | `next.config.ts` | Explicitly set `productionBrowserSourceMaps: false`. |
| **3.6** | PDPA Right to Erasure (Account/Data Deletion — Multi-App Safe!) | `supabase/migrations/20261212000000_always_on_and_hardening.sql`, `src/app/api/account/erase/route.ts`, `src/app/settings/settings.tsx` | Add `service_role` RPC `public.erase_harnkan_user(p_user uuid)`: deletes `public.profiles`, deletes `public.slip_reads`, deletes `public.trips` where `created_by = p_user`, strips PII (`promptpay_id = null, payee_name = null, pending_user_id = null, user_id = null`) on remaining `public.members` rows (keeping group math intact without PII). **Does NOT touch `slipjot`/`factfit` or delete shared Google `auth.users`.** Add `POST /api/account/erase` (same-origin + authenticated + signs out globally) and a clear 2-step confirmation control in `/settings` ("ลบข้อมูลของฉันออกจากหารกัน"). |
| **3.7** | Legal / Subprocessor & AI Disclosure Compliance | `src/app/privacy/page.tsx`, `src/components/trip/slip-sheet.tsx` | Name all subprocessors explicitly in `/privacy`: **Vercel** (เว็บโฮสติ้ง/Edge), **Supabase** (ฐานข้อมูล Postgres และระบบยืนยันตัวตน โซนสิงคโปร์), **Google** (Gemini Vision อ่านสลิป และ Google OAuth). Document the new self-serve erasure control. Verify `SlipSheet` shows a concise inline note before upload that the image is processed by AI (not bank-verified) and discarded immediately. |

---

## Phase 4: Surgical UX/UI Polish (Mobile UX 10 Rules + Humanizer)

Strictly preserve all locked visual rules in `HANDOFF.md`:

1. **Mobile UX 10 Rules Audit (`UI-Design/Mobile-Web-UX-Agent-Rules.md`):**
   - **`src/components/ui.tsx` (`Sheet`, line 78):** Add `overscroll-contain` (`overscroll-behavior: contain`) to the scrollable body container so scrolling inside sheets never drags the background page.
   - **Inputs (`expense-sheet.tsx`, `members-tab.tsx`, `page.tsx`, `join.tsx`, `settings.tsx`):**
     - Ensure `inputMode="decimal"` on baht/weight inputs and `inputMode="numeric"` on PromptPay/phone inputs.
     - Add appropriate `enterKeyHint` (`"done"`, `"next"`, `"send"`) on mobile forms.
     - Verify every `<input>`, `<select>`, `<textarea>` renders at `>= 16px` (`text-body`) to prevent iOS Safari auto-zoom.
   - **Hover & Touch (`globals.css`):** Verify no sticky `:hover` states leak on touchscreens outside Tailwind v4's hover media query, and all interactive elements (`button`, `a`, `[role="button"]`) inherit `touch-action: manipulation` + clean `:active` feedback.
2. **Humanizer Thai Copy Pass:**
   - Review error messages, empty states, `/privacy`, `/settings`, and `/demo` banner so Thai phrasing is crisp, warm, natural, and direct (zero robotic/translated phrasing, consistent vocabulary — never use banned words `"ติ๊ก"` / `"เคลียร์"` / `"PAID"`).

---

## Phase 5: Portfolio & README Upgrade (Obsidian Evaluator Rubric)

Align with `07-Career-Internship/Claude-Portfolio-Evaluator-Rubric.md`:

1. **`README.md`:**
   - Top bar: add direct link to **`Live Interactive Demo (/demo)`** right beside `https://harnkan-ten.vercel.app` and showcase video.
   - Add a crisp **Mermaid Architecture Diagram** (`flowchart LR`) showing PWA/IndexedDB + Next.js App Router + Supabase RLS/Realtime + `@harnkan/slip-reader` + Dual-Layer Keep-Alive.
   - Update **Security & Privacy** section with the new hardening controls (canonical origin/Sec-Fetch-Site, idempotent HMAC slip `jti`, prompt-injection guard, PDPA self-serve erasure, `noindex` on private routes, named subprocessors).
   - Add a short **Always-On Reliability** note explaining how Vercel Cron + GitHub Actions keep the shared Singapore Supabase stack live 24/7 + client-only `/demo` resilience.
   - Polish English README prose via Humanizer so it reads like a sharp senior-level engineering writeup (no AI fluff).
2. **`CLAUDE.md`:** Update top status line date & capabilities (keep-alive, `/demo`, security hardening, PDPA erasure).

---

## 6. Verification Checklist (Required Before Stopping)

`hydrogen` must run and verify all checks locally (start Docker + local Supabase only for DB/E2E tests, then stop cleanly if needed):

1. `npm run lint` — 0 errors
2. `npm run typecheck` — 0 errors
3. `npm test` — all unit tests pass (add tests for `slip-token` `jti`/replay, `demo-store`, `api-guard`, `keepalive` auth check)
4. `npm run db:reset` + `npm run test:db` — all RLS/RPC tests pass, including new tests in `tests/db/rpc.test.ts` for:
   - `keepalive_ping` (blocked for `anon`/`authenticated`, allowed for `service_role`)
   - `erase_harnkan_user` (wipes `profiles` + owned `trips` + member PII, preserves non-owned trip math, blocked for non-`service_role`)
   - `note_api_action` rate limiting
5. `npm run test:e2e` — existing E2E specs + new `/demo` E2E test (open `/demo` without DB auth, add expense, open PromptPay QR, run simulated slip scan, confirm stamp-and-tear, reset)
6. `npm run build` — production build succeeds cleanly
7. **STOP & REPORT TO USER** with:
   - Summary of commits & test counts
   - Exact checklist of required env vars (`CRON_SECRET` in Vercel + GitHub Secrets; optional `SLIP_CLAIM_SECRET`)
   - Explicit confirmation prompt before running:
     1. `npx supabase db push --dry-run` → `npx supabase db push --remote --yes`
     2. `git push origin main`
     3. Live smoke test + `/api/health` & `/api/cron/keepalive` verification
     4. Optional Obsidian Portfolio Evaluator Rubric re-score
