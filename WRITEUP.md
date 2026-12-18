# Writeup

## What the real problem was
Sara needs a Persian, RTL triage screen she can trust all day: one live "needs
attention" list of high-severity unanswered tickets (overdue **and** approaching
breach) measured in Tehran business time, an honest urgent count, and a safe
click-only reply drafter that never promises money, amounts or dates. The data
is a CSV export; there is no database.

## Assumptions
- Tehran is fixed UTC+03:30; open Sat–Wed 09:00–17:00; the 26 listed 1405
  holidays are hardcoded as converted Gregorian dates.
- `severity_hint` is trusted input; only `category` is inferred.
- Resend = same `customer_id` + normalized body (NFC, ZWNJ→space, yeh/kaf,
  Persian/Arabic digits, trailing punctuation); earliest is canonical.
- Jalali `1405/01/xx hh:mm` timestamps (ASCII or Persian digits) are Tehran
  local time; one fully blank CSV line is dropped (332 of 333 eval rows are
  messages).
- `urgent-count` shows overdue rows only (QA table); list heading shows all
  attention rows. English/FA language is detected from script ratio.
- No live LLM key was available: LLM code paths are implemented and mock-tested,
  keyword fallback produced `predictions.csv`.

## What was wrong and how I found it
- `sla.py` computed Mon–Fri in **UTC** with zero holidays; `docker-compose.yml`
  set the SLA to **24h** (README says 2). Found reading config/code, confirmed
  by red calendar tests and `C-CLI-5`.
- `dedup.py` missed ZWNJ/yeh/kaf/digit/punctuation variants; `orders.py` only
  matched ASCII digits. Found by edge-fixture tests.
- `analysis.py`/`api.py` **prefetched drafts on upload**, spending quota before
  a click. Caught by inspect-source and a spy test (`I-API-6`).
- `drafts.py` hardcoded `language:"en"`, `blocked:false`, validated nothing and
  returned 500 without an LLM. Caught by draft-safety tests.
- Frontend used wall-clock minutes with no interval, fed only urgent IDs to the
  list, rendered the draft as a `<div>`, lacked `draft-approve`/`draft-warning`,
  and was English/LTR. Caught by component + Playwright tests.
- `analysis.py` leaked `NaN` (`order_ref`/`duplicate_of`) into JSON (caught by
  the CLI smoke test); `ingest.py` mis-parsed ASCII Jalali dates as year 1405
  and dropped Persian-digit ones (found generating `predictions.csv`: 333 eval
  rows vs 322 report rows).
- Frontend crashed when `category_counts` omitted zero-count categories (found
  by Playwright on the edge fixture); guarded with `?? 0`.

## What I cut and why
No database/auth/sending/deployment (out of scope), no Persian calendar library
(hardcoded converted holidays), no LLM tuning/retries or live-provider call
(no key/quota), no new endpoints beyond `attention` on `/api/analyze` and the
existing `/api/draft`. CLI JSON schema and QA test ids were kept frozen.

## Where the AI misled me
AI-generated starter comments sounded authoritative but encoded wrong contracts
("timestamps normalized to local time upstream", "prefetch so drafts are
instant"). My own AI-drafted test vectors also wrongly treated Sun 2026-08-23
(1405/06/01, a holiday) as a workday and miscounted the Fri→Mon gap; checking
against `jdatetime`-converted holidays fixed both. Initial `predictions.csv`
silently skipped bad-date rows until row-count verification exposed it.

## How I know classification is good enough
Only the keyword fallback is live here, so the LLM path is verified by mocked
tests, not live accuracy. Deterministic 5-per-category spot check of 30 eval
predictions (`AI_LOGS/eval-spot-check.md`) found **23/30 plausible**; misses are
semantic Persian/Finglish cases (`other`/`account`/`payment`, e.g. "model
different" or double charge classed as account). That is the main quality
limitation of running without an LLM; enabling `LLM_*` replaces the fallback
without schema changes.

## How AI-written replies are safe
Drafts are generated only on click (prefetch deleted), customer text is wrapped
as untrusted data with explicit ignore-instructions rules, language is detected
from the customer body, and every reply is regex-validated for refusals,
money/refund/compensation/time words, currency symbols and any digits outside
`BZ-` order refs. Unsafe, empty, timed-out or unconfigured cases return
`200 blocked:true` with empty `draft` and warnings; only safe drafts are cached;
Sara edits in a textarea and approval copies text — nothing is sent.
