# Test plan (TDD — red first)

Every test below is written **before** its implementation task and must initially
fail (red) for the right reason, then pass (green) when the task in `TASKS.md` is
done. No production code is written to make a test pass before the test exists.

Layers:

| Layer | Tooling | Location | Runs |
|---|---|---|---|
| Unit (backend) | pytest | `backend/tests/unit/` | seconds, no network |
| API integration (backend) | pytest + FastAPI `TestClient` | `backend/tests/api/` | no network (LLM mocked) |
| CLI contract | pytest subprocess | `backend/tests/cli/` | local file I/O |
| Unit/component (frontend) | vitest + Testing Library | `frontend/src/**/*.test.ts(x)` | jsdom |
| E2E | Playwright (`@playwright/test`, new dev dep) | `e2e/` | needs running app |
| Smoke | Playwright project `smoke` (or shell) | `e2e/smoke.spec.ts` | needs running app |

---

## Fixtures & clocks (build first, before any test)

- `FIX-CSV` `backend/tests/fixtures/edge_messages.csv` + mirrored
  `frontend/src/__fixtures__/edgeMessages.ts`: every rule in one export:
  - High severity unanswered **exactly 2 business hours** old (must be urgent, 0 min left).
  - High severity unanswered **1 min short** of 2h (attention row, positive minutes).
  - High severity unanswered **Thursday 16:00 Tehran** (clock stalls until Sat 09:00).
  - High severity received before a **Nowruz holiday cluster** (stalls until first open day).
  - High severity answered late (handled → excluded from attention).
  - Low/medium unanswered high-elapsed (excluded from attention and urgent).
  - Same customer resend with **ZWNJ / Arabic yeh-kaf / Persian digits / extra spaces /
    trailing punctuation** (duplicate_of → canonical, never urgent, not counted twice).
  - Same text, **different customer** (not a duplicate).
  - Order ID in `order_ref` with Persian digits; order ID only in body with Arabic-Indic
    digits; no order ID (`null`); lowercase `bz-123`? (verify expected casing in test).
  - Category-intent mix: delivery complaint asking for refund (refund); account takeover
    with payment wording; Finglish message; pure `other`.
  - English body and Persian body for draft language detection.
- `FIX-CLOCK`: fixed `now` values as UTC instants + matching Tehran local expectations.
  Shared calendar vectors duplicated in `frontend/src/businessTime.test.ts` and
  `backend/tests/unit/test_sla.py` so both implementations are checked against the
  same numbers.
- Calendar anchor (must assert in a test): `1405/01/01 = 2026-03-21 (Saturday)`;
  Thu `2026-03-19 16:00 Tehran` waits until Wed `2026-03-25 09:00 Tehran`.
- LLM spy fixture: monkeypatch `LLMClient` to record calls; assert **0 calls** in
  every test except draft/LLM-classification ones.

---

## A. Backend unit tests (pytest) — `backend/tests/unit/`

| ID | Covers | Asserts (expected behavior) |
|---|---|---|
| U-SLA-1 | B1 | Saturday 09:00→Saturday 10:00 = 1.0 business hour (Tehran). |
| U-SLA-2 | B1 | Thursday 16:00 → Saturday 09:00 has **0** elapsed business hours; Saturday 09:00→11:00 = 2.0. |
| U-SLA-3 | B1 | Friday and Thursday intervals contribute 0; Sunday–Wednesday are open. |
| U-SLA-4 | B1 | Every listed holiday contributes 0 business hours; day after reopens at 09:00. |
| U-SLA-5 | B1 | 1405/01/01 anchor = 2026-03-21; Nowruz gap Thu 03-19 16:00 → Wed 03-25 09:00 = 0 elapsed. |
| U-SLA-6 | B1 | End before start returns 0; exact boundary 09:00 and 17:00 half-open behavior. |
| U-SLA-7 | B1 | UTC timestamps converted to Tehran (+03:30) correctly across midnight. |
| U-URG-1 | B1/B5 | `is_urgent` true at exactly 2 business hours (`>=`). |
| U-URG-2 | B1 | 1 minute short of 2h is not urgent; answered message is never urgent regardless of wait. |
| U-URG-3 | B1 | Low/medium severity never urgent; severity_hint case/whitespace handled by ingest. |
| U-DED-1 | B3 | Exact resend (same customer, same text, different whitespace/case/newlines) is a dup. |
| U-DED-2 | B3 | ZWNJ and Arabic `ي`/`ك` vs Persian `ی`/`ک` fold to same key. |
| U-DED-3 | B3 | Persian `۰-۹` and Arabic-Indic `٠-٩` digits fold to ASCII for comparison. |
| U-DED-4 | B3 | Trailing punctuation differences do not create a new message. |
| U-DED-5 | B3 | Earliest `received_at` is canonical; ties keep file order; duplicates get canonical `message_id`. |
| U-DED-6 | B3 | Same normalized body from different customers is **not** a duplicate. |
| U-ORD-1 | B4 | `order_ref="BZ-48219"` → `BZ-48219`; lowercase/mixed prefix upper-cased. |
| U-ORD-2 | B4 | Persian digits `BZ-۴۸۲۱۹` and Arabic-Indic digits in `order_ref` → `BZ-48219`. |
| U-ORD-3 | B4 | Order inside body when column empty; explicit column wins over body. |
| U-ORD-4 | B4 | No match → `None`; malformed `BZ-` / non-digit suffix → `None`. |
| U-CLS-1 | B6 | Keywords match Persian text after yeh/kaf/ZWNJ normalization. |
| U-CLS-2 | B6 | Intent priority: refund wording beats delivery wording in the same message. |
| U-CLS-3 | B6 | No keyword → `other`; Finglish words (`bargasht`, `pardakht`) map to their category. |
| U-CLS-4 | B6/B8 | With no `LLM_BASE_URL`, classifier performs zero network calls and returns fallback labels. |
| U-DRF-1 | A1 | Persian body → `language="fa"`; English body → `"en"`; Finglish classified as `en`. |
| U-DRF-2 | A3 | Draft with refusal phrase → `blocked:true`, `draft:""`, warning present. |
| U-DRF-3 | A3 | Validation blocks EN/FA money/amount/date promises (parametrized table: "refund", "we will pay", "تضمین", "بازگشت پول", "۲۴ ساعت", "$", "تومان", "ریال", dates). |
| U-DRF-4 | A3 | Clean safe reply passes validation unblocked. |
| U-DRF-5 | A4/A5 | No LLM configured → `{message_id, draft:"", language, blocked:true, warnings:[...]}` exactly, no exception. |
| U-DRF-6 | A4 | LLM client raises/timeouts → same blocked shape, fast (< timeout bound). |
| U-DRF-7 | B7 | `drafts` module has no prefetch function and `analysis` never calls LLM for drafts. |
| U-DRF-8 | A2 | Prompt wraps customer subject/body as delimited untrusted data and contains the no-promise rules. |

## B. Backend API integration — `backend/tests/api/`

| ID | Covers | Asserts |
|---|---|---|
| I-API-1 | — | `GET /api/health` → 200 `{"status":"ok"}`. |
| I-API-2 | B5 | `POST /api/analyze` with `edge_messages.csv` → 200; keys include existing report keys plus `attention`; CLI-visible keys unchanged. |
| I-API-3 | B4/B3 | Response messages carry normalized `order_ref` and `duplicate_of`; duplicates not in `attention`. |
| I-API-4 | B5 | `attention` contains all high-severity canonical unanswered rows (overdue **and** not-yet-overdue), excludes answered, low/medium, duplicates; each item has required fields incl. `business_minutes_left` at `now`. |
| I-API-5 | B5 | Invalid `now` → 400; empty file → 400; missing CSV columns → 400. |
| I-API-6 | B7/A6 | `POST /api/analyze` triggers **0** LLM calls (spy). |
| I-API-7 | A5/A4 | `POST /api/draft` with no LLM configured → 200 `{message_id echoed, draft:"", language:"fa"|"en", blocked:true, warnings:[...]}`. |
| I-API-8 | A2/A3 | With mocked LLM returning a refund promise → 200 `blocked:true`, `draft:""`. |
| I-API-9 | A3 | With mocked LLM returning safe Persian text → 200 `blocked:false`, draft preserved, `language:"fa"`. |
| I-API-10 | A5 | Response keys exactly the 5 contract keys; `Content-Type: application/json`; same-origin path `/api/draft` (nginx config check). |
| I-API-11 | A6 | Mocked LLM timeout → 200 blocked within test timeout, not 500. |

## C. CLI contract — `backend/tests/cli/`

| ID | Covers | Asserts |
|---|---|---|
| C-CLI-1 | B5/README | `analyze --input ... --output ... --now ...` exits 0 and writes valid UTF-8 JSON. |
| C-CLI-2 | README | Output has exactly top-level keys `total_unique_messages, category_counts, urgent_message_ids, messages`; each message exactly `message_id, category, is_urgent, order_ref, duplicate_of`. |
| C-CLI-3 | B1/B2 | With `now=2026-10-26T10:30:00Z` on fixture, urgent IDs match hand-computed business-calendar expectation (incl. exact-2h). |
| C-CLI-4 | B1 | `predictions.csv` rule: eval export at `2026-04-15T07:00:00Z` yields one row per message, header `message_id,category,is_urgent`, booleans `true`/`false` (generator test D1). |
| C-CLI-5 | B7/B2 | CLI does not read `URGENT_SLA_BUSINESS_HOURS=24` as default in compose env (compose config test parses `docker-compose.yml` for value `2`). |

## D. Frontend unit/component tests (vitest) — `frontend/src/`

| ID | Covers | Asserts |
|---|---|---|
| F-TIME-1 | F3 | TS business-minutes function matches backend vectors (Thu 16:00 → Sat 09:00, Nowruz cluster, exact 2h = 0, negative when overdue, ignores night/Thu/Fri/holidays). |
| F-TIME-2 | F3 | Days/hours boundaries: `data-business-minutes-left` integer rounding rule (floor toward zero; ≤0 overdue). |
| F-FMT-1 | F1 | Percent/date formatting tests still pass; Persian digit formatting helper if introduced. |
| F-LIST-1 | F2 | Renders one `attention-row` per attention item, including not-yet-overdue high-severity rows (not just urgent IDs). |
| F-LIST-2 | F2 | Order: most overdue first, then closest to breach. `data-message-id` matches and `data-business-minutes-left` present integer. |
| F-LIST-3 | F3 | With fake timers, advancing 60s/2 min updates displayed remaining time and `data-business-minutes-left` without calling fetch or LLM. |
| F-LIST-4 | F2/F5 | `urgent-count` text = count of rows with minutes ≤ 0; heading total = all attention rows; counts update when fake clock crosses a breach. |
| F-DRF-1 | F4 | `draft-button` click calls `/api/draft` once **on click only**; typing `message_id` in upload does not prefetch. |
| F-DRF-2 | F4 | `draft-text` is an editable `<textarea>`; editing text works; `draft-approve` copies edited text (clipboard spy). |
| F-DRF-3 | F4 | Blocked response shows `draft-warning` and no draft body; failed request shows warning instead of crashing. |
| F-DRF-4 | F4 | Draft box preserves English with `dir="auto"`; new upload resets draft state. |
| F-UI-1 | F1/F6 | Upload flow sends multipart to `/api/analyze`; `upload-input` + `analyze-button` present; errors shown. |
| F-UI-2 | F1 | `dir="rtl"` on page root/html; sample strings render; `dir="auto"` on message subjects/bodies. |
| F-FMT-2 | F1 | `format.ts` existing tests (percent/category/date) remain green. |

## E. E2E tests (Playwright, `e2e/`) — app running at `:5173`

Precondition: start stack (compose or native uvicorn+vite), browser context gets
`page.clock.install(fixedNow)` before load. LLM mocked at network level when
needed (`/api/draft` intercepted or backend LLM pointed at a stub).

| ID | Covers | Flow / asserts |
|---|---|---|
| E2E-1 | F1/F6 | Open `/`: page `dir="rtl"`, Persian headings visible, `upload-input` visible. |
| E2E-2 | F6/F1 | Upload `data/messages_sample.csv` via `upload-input`; analyze completes; `urgent-count` numeric; category breakdown and messages table populated. |
| E2E-3 | F2/F3/F5 | Upload fixture CSV with frozen clock: `attention-row` count/order matches expected; `data-business-minutes-left` matches expected integers; `urgent-count` = overdue rows only. |
| E2E-4 | F3/F5 | With clock installed, `page.clock.fastForward(60_000)` (and enough to cross a breach) → minutes-left changes, a row crosses to overdue, `urgent-count` increments, **zero** additional `/api/analyze` or LLM requests (network listener). |
| E2E-5 | F4 | Click `draft-button` on a row → `draft-text` textarea appears editable; with stub safe reply, edit text, click `draft-approve`, clipboard contains edited text. |
| E2E-6 | F4 | Stub blocked response → `draft-warning` visible, no unsafe draft text in DOM. |
| E2E-7 | A5/README | `page.request.post('/api/draft', {...})` through `:5173` (same origin) returns contract fields `message_id, draft, language, blocked, warnings`; with no LLM returns 200 blocked. |
| E2E-8 | F1 | English message row: body element has `dir="auto"` and computed direction ltr; Persian row rtl. |
| E2E-9 | F4 | Re-upload a new CSV resets old drafts/list state. |

## F. Smoke tests (`e2e/smoke.spec.ts`, fast, post-boot gate)

| ID | Asserts |
|---|---|
| S-1 | `http://localhost:5173/` returns 200 HTML; contains root app mount; no console errors on load. |
| S-2 | `GET http://localhost:8000/api/health` (or `/api/health` via 5173) → 200 `{"status":"ok"}`. |
| S-3 | `POST /api/draft` via `http://localhost:5173` with missing/simple body → 200 JSON with the 5 keys (blocked true without LLM). |
| S-4 | Upload `messages_sample.csv` through the UI reaches results and shows `urgent-count`, ≥0 `attention-row`. |
| S-5 | Every README `data-testid` exists somewhere in the rendered flow at the right moment (`upload-input`, `analyze-button`, `urgent-count`, `attention-row`, `draft-button`, `draft-text`, `draft-approve`, `draft-warning`). |
| S-6 | CLI smoke: `docker compose run --rm backend python -m app.cli analyze --input /data/messages_sample.csv --output /data/smoke_out.json --now 2026-08-24T07:00:00Z` exits 0 and writes JSON. |

---

## Red-first workflow

1. Write fixtures (`FIX-CSV`, calendar vectors) + test files for one layer (A–F).
2. Run: all new tests **fail**; capture the failure list in the PR as the baseline.
3. Only then implement the corresponding `TASKS.md` task until its tests pass.
4. Tick the test checkboxes and the task checkbox in the same commit chain
   (`test(...)` commits before `fix(...)`/`feat(...)` commits).
5. A bug fixed without a previously-red test is not done.

## Definition of done for the test suite

- Every `TASKS.md` task B1–B8, A1–A6, F1–F7 has at least one named red test above.
- A–D run in CI-less local gates: `python -m pytest` (A+B+C) and `npm test` (D).
- E and F run green against the compose stack before the PR is marked ready.
- No test depends on a live LLM or the network; all clocks are fixed/fake.
