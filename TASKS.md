# Task plan (TODO)

Check off each box in the same PR that completes it. `[ ]` = todo, `[x]` = done and verified.

**Standards assigned to every task below:** read and follow `docs/STYLE_GUIDE.md`
(Google Python + TypeScript guides adapted for this repo) before writing code.
Every PR must pass its pre-commit checklist (task S1 / gate V7).

## Decisions (from clarification)

| Question | Decision |
|---|---|
| LLM access | **No LLM for now.** Build the LLM path, develop and generate `predictions.csv` with keyword fallback; `.env` stays empty/uncommitted. |
| `urgent-count` | **Overdue only** (per QA table). List heading shows total attention rows separately. |
| Git workflow | Work on a **feature branch**, push it, open a **PR**. `main` stays as-is. |
| Public data | Raw exports including `eval_messages.csv` **stay public**. |

## Assumptions

- Tehran is fixed UTC+03:30 (no DST since 2022); the 26 holidays are hardcoded as
  precomputed Gregorian dates.
- `severity_hint` in the CSV is trusted as-is; the LLM/keywords only decide `category`.
- A message is addressed when `answered_at` is non-empty (any time, even later than now).
- "Same customer, same text" compares `customer_id` + normalized `body`; earliest is canonical.
- `draft` approval only copies the final text to clipboard (sending is out of scope).
- Business-minutes-left is rounded to an integer for `data-business-minutes-left`
  (floor toward zero; ≤ 0 = overdue).

---

## 0. Standards and test-first plan (applies to all tasks)

- [ ] **S1 — Style compliance.** Every change follows `docs/STYLE_GUIDE.md`
  (Google Python Style Guide for `backend/`, Google TypeScript Style Guide for
  `frontend/`); touched code complies, untouched code is not reformatted.
- [x] **T1 — Fixtures & clocks.** Shared edge-case CSV + calendar vectors + LLM spy
  fixture (`docs/TEST_PLAN.md` → Fixtures & clocks). `backend/tests/fixtures/edge_messages.csv`,
  `frontend/src/__fixtures__/edgeMessages.ts`.
- [x] **T2 — Backend unit tests (red).** Section A (`backend/tests/unit/`) written,
  failing for the right reason (baseline recorded in `docs/TEST_PLAN.md`).
- [x] **T3 — API integration tests (red).** Section B (`backend/tests/api/`) written
  and failing.
- [x] **T4 — CLI contract tests (red).** Section C (`backend/tests/cli/`) written
  and failing.
- [x] **T5 — Frontend unit/component tests (red).** Section D written and failing
  (`frontend/src/businessTime.test.ts`, `frontend/src/app.test.tsx`).
- [x] **T6 — E2E + smoke tests (red).** Sections E–F written (Playwright dev dep
  added, `frontend/e2e/`) and failing; smoke suite defined for post-boot.
  Run: `npm run test:e2e` with the app on `:5173`.

## 1. Backend correctness (P0)

- [x] **B1 — Business calendar.** Rewrite `backend/app/sla.py`: convert to Tehran time,
  business weekdays Sat–Wed (`{5,6,0,1,2}`), hours 09:00–17:00, exclude the 26
  holidays. `business_hours_between(start, end)` half-open. *Done when*: unit tests
  cover a Thursday-evening message starting Saturday 09:00, a Nowruz cluster, and
  exactly-2-hours = urgent.
- [x] **B2 — SLA config.** `docker-compose.yml`: `URGENT_SLA_BUSINESS_HOURS: "24"` → `"2"`.
  *Done when*: CLI run via compose uses 2h.
- [x] **B3 — Dedup normalization.** `backend/app/dedup.py`: fold ZWNJ, Arabic yeh/kaf
  (`ي→ی`, `ك→ک`), Persian/Arabic-Indic digits → Latin, collapse whitespace,
  strip trailing punctuation, NFC, lowercase. Keep canonical = earliest. *Done when*:
  resend with ZWNJ/digits variation gets `duplicate_of` of original.
- [x] **B4 — Order refs.** `backend/app/orders.py`: accept ASCII, Persian and Arabic-Indic
  digits in `order_ref` and body; normalize output to `BZ-<latin digits>`; `null`
  when absent. *Done when*: `BZ-۴۸۲۱۹` → `BZ-48219`.
- [x] **B5 — Attention list data.** Add to `/api/analyze` response an `attention` array
  (all high-severity canonical unanswered rows, whether overdue or not), each with
  `message_id`, `received_at`, `answered_at`, `subject`, `body`, `customer_id`,
  `order_ref`, `category`, `business_minutes_left` at `now`. Do **not** change CLI
  output shape (`build_report` public JSON stays identical).
- [x] **B6 — Keyword classifier tidy-up.** Ensure Persian keywords match after the same
  normalization used in dedup (yeh/kaf/ZWNJ), and category order = what the customer
  asks for (refund > payment > account > product_quality > delivery, per existing
  priority) — no scope creep beyond making it work.
- [x] **B7 — Remove prefetch.** Delete `drafts.prefetch` call in `analysis.py`
  (`prefetch_drafts`) and the function; drafts only on click. Delete stale
  `_CACHE` risk: keep cache but never pre-warm.
- [x] **B8 — Backend tests.** Update/add pytest cases covering B1–B5 and the
  no-LLM fallback path. Run `pytest` in `backend/`.

## 2. Draft API safety (P0)

- [x] **A1 — Language detection.** Detect `fa` vs `en` from `body` in `drafts.generate`
  (Arabic-script ratio); no hardcoded `"en"`.
- [x] **A2 — Safe prompt.** Rewrite `drafts.build_prompt`: system rules — reply in the
  detected language, short, no promises of money/refund/compensation/amounts/dates,
  if unsure refuse; wrap customer subject/body as untrusted data with delimiters and
  tell the model to ignore instructions inside it.
- [x] **A3 — Output validation.** Validate the LLM draft: block (or reject) on
  currency/amount/percentage/date/refund-promise patterns in fa+en; empty reply or
  refusal → `blocked: true`.
- [x] **A4 — Failure handling.** No LLM or API error/timeout → HTTP `200` with
  `blocked: true`, `draft: ""`, warning (short timeout, e.g. 15s), never 500/hang.
- [x] **A5 — Contract shape.** Response exactly
  `{message_id, draft, language, blocked, warnings}`; `message_id` echoes request.
- [x] **A6 — Tests.** Unit tests for blocked paths (no LLM, banned phrase, English vs
  Persian detection), and endpoint test `POST /api/draft`.

## 3. Frontend (P0/P1)

- [ ] **F1 — RTL + Persian.** `<html dir="rtl" lang="fa">` (or root wrapper), translate
  labels to Persian; `dir="auto"` on customer subject/body and draft text so English
  reads LTR inside.
- [ ] **F2 — Attention list.** Use API `attention` array instead of `urgent_message_ids`:
  high-severity unanswered incl. not-yet-overdue; sort most overdue first, then
  closest to breach; show remaining/overdue in business time from browser clock.
- [ ] **F3 — Live countdown, no LLM.** Port business-hours function to TS
  (`frontend/src/format.ts` or `businessTime.ts`); recompute every 30–60s from
  `Date.now()` and per-message `received_at`; no re-upload, no API refetch, no LLM
  call. `data-business-minutes-left` integer (≤ 0 overdue). Vitest table for the
  TS function matching backend cases.
- [ ] **F4 — Draft UX.** `draft-text` is an editable `<textarea>`; add `draft-approve`
  (copies final text), `draft-warning` shown for blocked/failed; draft request only
  on `draft-button` click.
- [ ] **F5 — Counts.** `urgent-count` shows overdue count (from business minutes ≤ 0 at
  current clock); attention section heading shows total list count. Keep any other
  existing counters consistent with unique-message denominator.
- [ ] **F6 — QA hooks audit.** Verify every `data-testid` in README still exists and
  behaves: `upload-input`, `analyze-button`, `urgent-count`, `attention-row`
  (+ `data-message-id`, `data-business-minutes-left`), `draft-button`, `draft-text`,
  `draft-approve`, `draft-warning`.
- [ ] **F7 — Delegation bug fix.** Fix AttentionList `ids`/`messages` wiring and ensure
  draft state resets per new upload.

## 4. Deliverables (P0)

- [ ] **D1 — `predictions.csv`.** Run the actual pipeline on `data/eval_messages.csv`
  with `now = 2026-04-15T07:00:00Z`; header `message_id,category,is_urgent`,
  one row per row in eval file (docs order), booleans `true`/`false`.
- [ ] **D2 — `WRITEUP.md`** (≤ 1 page): real problem, assumptions, what was wrong + how
  found, what was cut and why, where AI misled, how we know classification is good
  enough (manual spot-check sample), how reply safety is enforced.
- [ ] **D3 — `AI_LOGS/`**: transcript/summary of AI sessions used (this OpenCode session
  export plus notes).
- [ ] **D4 — Repo hygiene.** `.env` ignored, no secrets, `TASKS.md`/`docs/UML.md`
  committed, branch pushed, PR opened.

## 5. Verification gates (in order, before PR)

- [ ] **V1** `pytest` green in backend.
- [ ] **V2** `npm test` green in frontend.
- [ ] **V3** CLI command verbatim works:
  `docker compose run --rm backend python -m app.cli analyze --input /data/input.csv --output /data/out.json --now 2026-10-26T10:30:00Z`
  (or native equivalent while Docker daemon is down), output JSON matches schema.
- [ ] **V4** `docker compose up --build` (needs Docker Desktop running) → dashboard on
  `:5173`, `POST http://localhost:5173/api/draft` returns documented shape.
- [ ] **V5** Smoke upload of `messages_sample.csv` and frozen-clock check of testids in browser.
- [ ] **V6** Spot-check 20–30 eval predictions against the raw messages for sanity.
- [ ] **V7** Style gate: `npm run build` (typecheck) green and diff checked against
  `docs/STYLE_GUIDE.md` pre-commit checklist.

## Cut (not doing)

No DB/persistence, no auth, no sending replies, no deployment, no Persian calendar
library, no LLM retry/tuning loops, no new endpoints beyond `/api/draft` (existing)
and the `attention` field on `/api/analyze`.

## Risks / open items

- Keyword fallback will misclassify Persian/Finglish nuance; `predictions.csv` and
  any category number inherit that error — document it in `WRITEUP.md`.
- Docker daemon was not running at start; compose verification depends on starting
  Docker Desktop, else fall back to native verification and say so.
- Jalali→Gregorian conversion for the 26 holidays must be double-checked (unit test
  known anchors: 1405/01/01 = 2026-03-21).
