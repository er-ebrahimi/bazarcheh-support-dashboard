# Project style guide

Mandatory for all development in this repo (every task in `TASKS.md` inherits it).
It adapts the official Google style guides to this codebase — where they don't
overlap with a frozen contract in `README.md`, Google wins.

## Sources (normative)

- **Python:** Google Python Style Guide — <https://google.github.io/styleguide/pyguide.html>
- **TypeScript / JavaScript:** Google TypeScript Style Guide — <https://google.github.io/styleguide/tsguide.html>
- **Project contracts:** `README.md` (CLI schema, `/api/draft`, QA test ids) and
  `TASKS.md` decisions. These override style when in conflict.

Rule of thumb for legacy code: don't reformat files you aren't changing; make any
function you touch comply.

---

## Python (`backend/`)

**Formatting**
- 4-space indent, max line length 80, no semicolons, no backslash continuations
  (use parentheses). Two blank lines between top-level definitions.
- Imports: stdlib, third-party, project — one group per block. Import modules
  (`from app import sla`), not individual functions/classes. `__future__` first.
  New code uses package imports (`from app.sla import ...`); don't churn existing
  relative imports unless editing that file.
- `snake_case` functions/variables, `PascalCase` classes, `UPPER_CASE` module
  constants, leading `_` for private members.

**Language rules**
- Type annotations on every public function (parameters + return). Use
  `X | None`, `list[...]`, `dict[...]` (Python 3.11+).
- Docstrings on modules and public functions: summary line, then `Args:` /
  `Returns:` / `Raises:` only where non-obvious.
- Exceptions: raise built-in types (`ValueError` for bad input/api misuse). No
  bare `except:`; catch the narrowest exception. Never use `assert` for input
  validation — pytest asserts are fine in tests.
- No mutable default arguments (`def f(x, items=None)` not `items=[]`).
- Avoid mutable global state. The one allowed case (`drafts._CACHE`) must stay
  private (`_`) and accessed only through functions.
- Prefer implicit truthiness for sequences; use `is None` / `is not None` for
  `None` checks. No `== False` / `== True`.
- Comprehensions only for simple cases (single `for`, no nested filters).
- No power features: metaclasses, `__del__`, dynamic code eval, import hacks.
- `from __future__ import annotations` at top of modules (existing convention).

**Text & data**
- UTF-8 source; Persian/Arabic characters stay as real characters, not escapes.
- Never trust customer text; validate at API boundaries (`pydantic` models).

**Tests (`backend/tests/`)**
- pytest, plain `assert`, one behavior per test, name `test_<behavior>`.
- `conftest.py` autouse fixture already forces `LLM_BASE_URL` off — keep tests
  network-free unless explicitly testing the LLM client with a mock.

---

## TypeScript / React (`frontend/src/`)

**Formatting**
- 2-space indent, single quotes, semicolons, trailing commas where multi-line.
  Existing files follow Prettier-compatible formatting; keep it.
- `camelCase` variables/functions, `PascalCase` types and React components,
  `UPPER_CASE` module constants, `_` prefix only for unused params.
- Prefer named exports for new modules; leave existing default exports alone
  unless that file is being edited anyway.

**Language rules**
- `const` by default, `let` only when reassigned, never `var`. One variable per
  declaration.
- `strict` TS is on (`npm run build` runs `tsc --noEmit`). No `any`: use
  `unknown` and narrow, or define the type. Avoid `as` casts and `!` unless
  justified with a comment.
- Type-only imports use `import type` / `in type`.
- `===` / `!==`; braces on every block; iterate objects with `Object.keys/entries`
  and arrays with `for...of`, not `for...in`.
- Throw/instantiate errors with `new Error(...)`; keep `try` blocks narrow.
- No namespaces, no `require`, no `Object.defineProperty` getters, no prototypes.

**React**
- Function components + hooks only; one component per file under
  `src/components/`; shared logic in plain modules (`api.ts`, `format.ts`, new
  `businessTime.ts`).
- Keep state minimal and local; no global store for this app.
- Never add a clock/state source that triggers API or LLM calls per tick — the
  live countdown recomputes locally from `Date.now()`.
- Preserve QA hooks (`data-testid` values, `data-message-id`,
  `data-business-minutes-left`) exactly as listed in `README.md`.
- UI copy is Persian; page is RTL; user-generated text gets `dir="auto"`.
- Accessibility: real `<button>`, `<textarea>`, labels linked to inputs.

**Tests**
- Vitest + Testing Library (`npm test`), files `*.test.ts(x)` next to sources.
- Test behavior via roles/test ids, not implementation details.

---

## Comments
- Comments explain **why**, not what. No commented-out code.
- `// TODO: reason` / `# TODO: reason` only with a tracked task id from
  `TASKS.md`.

## Pre-commit / PR checklist (all tasks)
1. `python -m pytest` from `backend/` green.
2. `npm test` from `frontend/` green; `npm run build` typechecks.
3. Diff re-read against this file; no unrelated reformatting.
4. `README.md` contracts untouched (CLI JSON, `/api/draft`, test ids).
5. Commit message `type(subject): description` (see `AGENTS.md`).
