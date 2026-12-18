# Test plan (TODO — red first)

Check off each test in the same branch/PR that adds it and turns it green.
`[ ]` = not written; `[x]` = test written and baseline recorded.

Status:
- **Red baseline (2026-12-18):** backend `pytest` 41 failed / 28 passed; frontend
  `npm test` 8 failed / 7 passed (plus `businessTime.test.ts` failing to import the
  not-yet-created module); Playwright E2E+smoke 13 failed / 2 passed.
- **After B1–B8 (backend correctness):** all B unit/API/CLI tests green.
- **After A1–A6 (Draft API safety):** `pytest` 68 passed / 1 failed.
- **After F1–F7 (Frontend):** `npm test` **21 passed**; `npm run build` green;
  Playwright E2E+smoke **15 passed**. Only remaining red test across the repo:
  `C-CLI-4` (needs `predictions.csv`, deliverable D1). Fixed test-side issues
  found during green-up: selector matching both attention row and table cell in
  F-UI-2, `rowFor` helper returning a Promise, frozen clock paused via
  `page.clock.pauseAt` (install alone lets Time flow), Playwright has no
  `getByDisplayValue` (use `data-testid="draft-text"` count). Fixed product-side
  bug: `CategoryBreakdown` crashed when backend omitted zero-count categories
  (now `counts[cat] ?? 0`); backend JSON sanitized `NaN` `order_ref` for CLI and
  API (`_clean`). Fixed test-side calendar vectors earlier for Sun 2026-08-23
  (1405/06/01, a holiday).

Paths: backend unit `backend/tests/unit/`, API `backend/tests/api/`, CLI
`backend/tests/cli/`, frontend unit/component `frontend/src/`, E2E + smoke
`frontend/e2e/` (Playwright config `frontend/playwright.config.ts`, script
`npm run test:e2e`).

Layers:

- **A — Unit (backend):** pytest, `backend/tests/unit/`, seconds, no network.
- **B — API integration (backend):** pytest + FastAPI `TestClient`,
  `backend/tests/api/`, LLM mocked.
- **C — CLI contract:** pytest subprocess, `backend/tests/cli/`, local file I/O.
- **D — Unit/component (frontend):** vitest + Testing Library,
  `frontend/src/**/*.test.ts(x)`, jsdom.
- **E — E2E:** Playwright (`@playwright/test`), `frontend/e2e/`, app running.
- **F — Smoke:** Playwright, `frontend/e2e/smoke.spec.ts`, post-boot gate.

---

## Fixtures & clocks (build first, before any test)

- [x] **FIX-CSV** `backend/tests/fixtures/edge_messages.csv` + mirrored
  `frontend/src/__fixtures__/edgeMessages.ts`: one export containing every rule:
  - [ ] High severity unanswered **exactly 2 business hours** old (urgent, 0 min left).
  - [ ] High severity unanswered **1 min short** of 2h (attention row, positive minutes).
  - [ ] High severity unanswered **Thursday 16:00 Tehran** (clock stalls until Sat 09:00).
  - [ ] High severity received before a **Nowruz holiday cluster** (stalls until first open day).
  - [ ] High severity answered late (handled → excluded from attention).
  - [ ] Low/medium unanswered with high elapsed time (excluded everywhere).
  - [ ] Same customer resend with **ZWNJ / Arabic yeh-kaf / Persian digits / extra
    spaces / trailing punctuation** (duplicate_of → canonical, never urgent, counted once).
  - [ ] Same text from a **different customer** (not a duplicate).
  - [ ] Order ID in `order_ref` with Persian digits; order ID only in body with
    Arabic-Indic digits; no order ID (`null`); lowercase `bz-123` (verify expected casing).
  - [ ] Category-intent mix: delivery complaint asking for refund (→ refund); account
    takeover with payment wording; Finglish message; pure `other`.
  - [ ] English body and Persian body for draft language detection.
- [x] **FIX-CLOCK** fixed `now` UTC instants + matching Tehran expectations; same
  calendar vectors duplicated in `frontend/src/businessTime.test.ts` and
  `backend/tests/unit/test_sla.py`.
- [x] **FIX-ANCHOR** assert `1405/01/01 = 2026-03-21 (Saturday)`; Thu
  `2026-03-19 16:00 Tehran` waits until Wed `2026-03-25 09:00 Tehran`.
- [x] **FIX-LLM-SPY** monkeypatch `LLMClient` to record calls; assert **0 calls** in
  every test except draft/LLM-classification ones.

---

## A. Backend unit tests — `backend/tests/unit/`

- [x] **U-SLA-1** (B1) — Saturday 09:00→10:00 Tehran = 1.0 business hour.
- [x] **U-SLA-2** (B1) — Thu 16:00 → Sat 09:00 = 0 elapsed; Sat 09:00→11:00 = 2.0.
- [x] **U-SLA-3** (B1) — Thursday/Friday contribute 0; Sat–Wed are open.
- [x] **U-SLA-4** (B1) — every listed holiday contributes 0; day after reopens 09:00.
- [x] **U-SLA-5** (B1) — 1405/01/01 anchor = 2026-03-21; Nowruz gap Thu 03-19 16:00 →
  Wed 03-25 09:00 = 0 elapsed.
- [x] **U-SLA-6** (B1) — end before start = 0; half-open at 09:00 and 17:00.
- [x] **U-SLA-7** (B1) — UTC → Tehran (+03:30) conversion correct across midnight.
- [x] **U-URG-1** (B1/B5) — `is_urgent` true at exactly 2 business hours (`>=`).
- [x] **U-URG-2** (B1) — 1 min short is not urgent; answered message never urgent.
- [x] **U-URG-3** (B1) — low/medium never urgent; severity hint case/whitespace handled.
- [x] **U-DED-1** (B3) — exact resend (whitespace/case/newlines varied) is a dup.
- [x] **U-DED-2** (B3) — ZWNJ and Arabic `ي`/`ك` vs Persian `ی`/`ک` fold to same key.
- [x] **U-DED-3** (B3) — Persian `۰-۹` and Arabic-Indic `٠-٩` digits fold to ASCII.
- [x] **U-DED-4** (B3) — trailing punctuation differences do not create a new message.
- [x] **U-DED-5** (B3) — earliest `received_at` is canonical; ties keep file order;
  duplicates get canonical `message_id`.
- [x] **U-DED-6** (B3) — same normalized body from different customers is not a dup.
- [x] **U-ORD-1** (B4) — `BZ-48219` stays; lowercase/mixed prefix upper-cased.
- [x] **U-ORD-2** (B4) — Persian `BZ-۴۸۲۱۹` and Arabic-Indic digits → `BZ-48219`.
- [x] **U-ORD-3** (B4) — order in body when column empty; explicit column wins.
- [x] **U-ORD-4** (B4) — no match → `None`; malformed `BZ-` / non-digit suffix → `None`.
- [x] **U-CLS-1** (B6) — keywords match Persian text after yeh/kaf/ZWNJ normalization.
- [x] **U-CLS-2** (B6) — intent priority: refund wording beats delivery wording.
- [x] **U-CLS-3** (B6) — no keyword → `other`; Finglish (`bargasht`, `pardakht`) maps.
- [x] **U-CLS-4** (B6/B8) — no `LLM_BASE_URL` → zero network calls, fallback labels.
- [x] **U-DRF-1** (A1) — Persian body → `fa`; English body → `en`; Finglish → `en`.
- [x] **U-DRF-2** (A3) — refusal phrase → `blocked:true`, `draft:""`, warning present.
- [x] **U-DRF-3** (A3) — validation blocks EN/FA money/amount/date promises (table:
  "refund", "we will pay", "تضمین", "بازگشت پول", "۲۴ ساعت", "$", "تومان", "ریال", dates).
- [x] **U-DRF-4** (A3) — clean safe reply passes unblocked.
- [x] **U-DRF-5** (A4/A5) — no LLM configured → exact
  `{message_id, draft:"", language, blocked:true, warnings:[...]}` shape, no exception.
- [x] **U-DRF-6** (A4) — LLM raises/timeouts → same blocked shape, fast.
- [x] **U-DRF-7** (B7) — `drafts` has no prefetch; `analysis` never calls LLM for drafts.
- [x] **U-DRF-8** (A2) — prompt wraps customer subject/body as delimited untrusted
  data and contains the no-promise rules.

## B. Backend API integration — `backend/tests/api/`

- [x] **I-API-1** — `GET /api/health` → 200 `{"status":"ok"}`.
- [x] **I-API-2** (B5) — `POST /api/analyze` with `edge_messages.csv` → 200; report
  keys include existing ones plus `attention`; CLI-visible keys unchanged.
- [x] **I-API-3** (B4/B3) — messages carry normalized `order_ref` and `duplicate_of`;
  duplicates excluded from `attention`.
- [x] **I-API-4** (B5) — `attention` = all high-severity canonical unanswered rows
  (overdue **and** not-yet-overdue), excludes answered/low/medium/duplicates; each has
  required fields incl. `business_minutes_left` at `now`.
- [x] **I-API-5** (B5) — invalid `now` → 400; empty file → 400; missing columns → 400.
- [x] **I-API-6** (B7/A6) — `POST /api/analyze` generates **0** drafts with the LLM
  configured (complete_text spy; classify stubbed).
- [x] **I-API-7** (A5/A4) — `POST /api/draft` with no LLM → 200, echoed
  `message_id`, `draft:""`, `language`, `blocked:true`, non-empty `warnings`.
- [x] **I-API-8** (A2/A3) — mocked LLM returning a refund promise → 200 `blocked:true`,
  `draft:""`.
- [x] **I-API-9** (A3) — mocked LLM returning safe Persian text → 200 `blocked:false`,
  draft preserved, `language:"fa"`.
- [x] **I-API-10** (A5) — response keys exactly the 5 contract keys; JSON content
  type; `/api/draft` reachable same-origin (nginx config check).
- [x] **I-API-11** (A6) — mocked LLM timeout → 200 blocked within test timeout, not 500.

## C. CLI contract — `backend/tests/cli/`

- [x] **C-CLI-1** (README) — `analyze --input --output --now` exits 0 and writes
  valid UTF-8 JSON.
- [x] **C-CLI-2** (README) — top-level keys exactly
  `total_unique_messages, category_counts, urgent_message_ids, messages`; each message
  exactly `message_id, category, is_urgent, order_ref, duplicate_of`.
- [x] **C-CLI-3** (B1/B2) — `now=2026-10-26T10:30:00Z` on fixture → urgent IDs match
  hand-computed business-calendar expectation (incl. exact-2h).
- [x] **C-CLI-4** (B1/D1) — eval export at `2026-04-15T07:00:00Z` → one row per
  message, header `message_id,category,is_urgent`, booleans `true`/`false`.
- [x] **C-CLI-5** (B2) — compose config parses `URGENT_SLA_BUSINESS_HOURS` as `"2"`
  (not `"24"`).

## D. Frontend unit/component tests (vitest) — `frontend/src/`

- [x] **F-TIME-1** (F3) — TS business-minutes matches backend vectors (Thu 16:00 →
  Sat 09:00, Nowruz cluster, exact 2h = 0, negative overdue, ignores closed time).
- [x] **F-TIME-2** (F3) — `data-business-minutes-left` integer rounding rule
  (floor toward zero; ≤0 overdue).
- [x] **F-FMT-1** (F1) — percent/date formatting tests still pass; Persian digit
  helper if introduced.
- [x] **F-LIST-1** (F2) — one `attention-row` per attention item, including
  not-yet-overdue rows (not just urgent IDs).
- [x] **F-LIST-2** (F2) — order most overdue first then closest to breach;
  `data-message-id` and integer `data-business-minutes-left` present.
- [x] **F-LIST-3** (F3) — fake timers: advancing 60s/2 min updates displayed time and
  the data attribute with zero fetch/LLM calls.
- [x] **F-LIST-4** (F2/F5) — `urgent-count` = rows with minutes ≤ 0; heading = all
  attention rows; both update when fake clock crosses a breach.
- [x] **F-DRF-1** (F4) — `/api/draft` called once **on click only**; upload never
  prefetches.
- [x] **F-DRF-2** (F4) — `draft-text` is an editable `<textarea>`; `draft-approve`
  copies edited text (clipboard spy).
- [x] **F-DRF-3** (F4) — blocked response shows `draft-warning` and no draft body;
  failed request shows warning, no crash.
- [x] **F-DRF-4** (F4) — English draft keeps `dir="auto"`; new upload resets drafts.
- [x] **F-UI-1** (F1/F6) — upload sends multipart to `/api/analyze`; `upload-input`
  and `analyze-button` present; errors displayed.
- [x] **F-UI-2** (F1) — page `dir="rtl"`; `dir="auto"` on message subject/body.
- [x] **F-FMT-2** (F1) — existing `format.test.ts` remains green.

## E. E2E tests (Playwright, `e2e/`) — app running at `:5173`

Precondition each test: `page.clock.install(fixedNow)` before load; mock `/api/draft`
or point LLM at a stub.

- [x] **E2E-1** (F1/F6) — open `/`: `dir="rtl"`, Persian headings, `upload-input` visible.
- [x] **E2E-2** (F6/F1) — upload `messages_sample.csv`; analyze completes;
  `urgent-count` numeric; categories and messages table populated.
- [x] **E2E-3** (F2/F3/F5) — upload fixture CSV at frozen clock: attention count/order
  matches expected; `data-business-minutes-left` expected integers; `urgent-count` =
  overdue rows only.
- [x] **E2E-4** (F3/F5) — `page.clock.fastForward(...)` crosses a breach: minutes
  update, row becomes overdue, `urgent-count` increments, **zero** extra
  `/api/analyze` or LLM requests (network listener).
- [x] **E2E-5** (F4) — click `draft-button`: `draft-text` textarea editable; edit,
  click `draft-approve`, clipboard holds edited text.
- [x] **E2E-6** (F4) — stub blocked response: `draft-warning` visible, no unsafe text
  in DOM.
- [x] **E2E-7** (A5/README) — `request.post('/api/draft')` via `:5173` returns the 5
  contract fields; no-LLM returns 200 blocked.
- [x] **E2E-8** (F1) — English row body computed `ltr` with `dir="auto"`; Persian
  row `rtl`.
- [x] **E2E-9** (F4) — re-upload resets old drafts and list state.

## F. Smoke tests (`e2e/smoke.spec.ts`, post-boot gate)

- [x] **S-1** — `/` returns 200 HTML, app mounts, no console errors.
- [x] **S-2** — `/api/health` via `:5173` (or `:8000`) returns 200 `{"status":"ok"}`.
- [x] **S-3** — `POST /api/draft` via `:5173` returns 200 JSON with the 5 keys
  (blocked true without LLM).
- [x] **S-4** — upload `messages_sample.csv` through UI shows `urgent-count` and
  ≥0 `attention-row`.
- [x] **S-5** — all README testids appear at the right moment: `upload-input`,
  `analyze-button`, `urgent-count`, `attention-row`, `draft-button`, `draft-text`,
  `draft-approve`, `draft-warning`.
- [x] **S-6** — CLI smoke runs natively (`python -m app.cli analyze --input
  data/messages_sample.csv --output <tmp> --now 2026-08-24T07:00:00Z`) and exits 0
  with valid contract JSON (compose command is the production equivalent; Docker
  daemon may be down locally).

---

## Red-first workflow

- [x] Write fixtures (`FIX-CSV`, calendar vectors) + one layer's test files (A–F).
- [x] Run them: all new tests fail; record the failure list in the PR baseline.
  (Baseline recorded in header; guard tests that already satisfy the contract pass.)
- [ ] Implement the corresponding `TASKS.md` task until its tests pass.
- [ ] Tick test boxes + task checkbox together (`test(...)` commit before
  `fix(...)`/`feat(...)` commit).
- [ ] Any bug fixed without a previously-red test is not done.

## Definition of done

- [ ] Every `TASKS.md` task B1–B8, A1–A6, F1–F7 has at least one named red test above.
- [ ] `python -m pytest` (A+B+C) and `npm test` (D) green locally.
- [ ] E and F green against the compose stack before the PR is ready.
- [ ] No test depends on a live LLM or network; all clocks fixed/fake.
