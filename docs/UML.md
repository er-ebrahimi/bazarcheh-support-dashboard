# Bazarcheh dashboard — UML (as-is)

Current state of the code, not the target. ⚠ marks a defect found while drawing it.

There is **no database**. State lives in the uploaded CSV (per request) and one
in-process dict (`drafts._CACHE`). The "ER" section is therefore the logical model
of the export, not a physical schema.

---

## 1. Backend — classes and wiring

```mermaid
classDiagram
    direction LR

    class Settings {
        +float urgent_sla_business_hours
        +str|None llm_base_url
        +str|None llm_api_key
        +str llm_model
        +float llm_timeout_seconds
        +get_settings() Settings
    }

    class CLI {
        +main(argv) int
    }

    class FastAPI_App {
        +GET /api/health
        +POST /api/analyze(file, now?) JSON
        +POST /api/draft(DraftRequest) JSON
    }

    class DraftRequest {
        +str message_id
        +str|None customer_id
        +str subject
        +str body
    }

    class analysis {
        +parse_now(str) datetime
        +enrich(df, now, settings) DataFrame
        +build_report(df, include_details) dict
        +analyze(source, now, settings, include_details, prefetch_drafts) dict
    }

    class ingest {
        +parse_timestamps(Series) Series
        +load_messages(source) DataFrame
    }

    class orders {
        +find_order_ref(text) str|None
        +extract_order_ref(order_ref, body) str|None
    }

    class dedup {
        +normalize_body(text) str
        +dedup_key(customer_id, body) str
        +mark_duplicates(df) Series
    }

    class classify {
        +classify_keywords(subject, body) str
        +classify_messages(df, settings) Series
    }

    class urgency {
        +is_urgent(severity_hint, received_at, answered_at, now, sla_hours) bool
    }

    class sla {
        +is_business_day(day) bool
        +business_hours_between(start, end) float
    }

    class drafts {
        -dict _CACHE
        +build_prompt(subject, body) str
        +generate(message_id, subject, body, settings) dict
        +prefetch(messages, settings) None
    }

    class LLMClient {
        -str _url
        -str _model
        -dict _headers
        +complete_text(prompt) str
        +classify(messages) dict
        -_complete(client, message) str
    }

    CLI ..> analysis : analyze()
    FastAPI_App ..> analysis : analyze(prefetch_drafts=True) ⚠
    FastAPI_App ..> drafts : generate()
    analysis ..> ingest
    analysis ..> orders
    analysis ..> dedup
    analysis ..> classify
    analysis ..> urgency
    analysis ..> drafts : prefetch() ⚠
    urgency ..> sla
    classify ..> LLMClient : if llm_base_url
    drafts ..> LLMClient
    analysis ..> Settings
    drafts ..> Settings
    classify ..> Settings
    LLMClient ..> Settings
```

⚠ `api.py` calls `analyze(..., prefetch_drafts=True)`, which calls `drafts.prefetch()`
and spends one LLM request per urgent message **on upload** — before Sara clicks.
⚠ `sla.py` measures in UTC against weekdays Mon–Fri and has no holidays.
⚠ `docker-compose.yml` sets `URGENT_SLA_BUSINESS_HOURS=24`.

---

## 2. Data model (logical — CSV export, no DBMS)

```mermaid
erDiagram
    CUSTOMER ||--o{ MESSAGE : "sends (customer_id)"
    MESSAGE ||--o| ORDER : "references (order_ref, nullable)"
    MESSAGE ||--o| MESSAGE : "duplicate_of (self, nullable)"

    CUSTOMER {
        string customer_id PK "C72566"
    }

    ORDER {
        string order_ref PK "BZ-48219; may be Persian digits"
    }

    MESSAGE {
        string message_id PK "M2c2e5e10"
        string customer_id FK
        string channel "app | web_form | email | telegram | instagram"
        datetime received_at "UTC"
        datetime answered_at "UTC, nullable = unanswered"
        string subject
        string body "fa | en | Finglish, untrusted"
        string order_ref FK "nullable, also parsed from body"
        string severity_hint "low | medium | high"
        string category "derived: delivery, payment, refund, product_quality, account, other"
        string duplicate_of FK "derived, self-reference to canonical message_id"
        bool is_urgent "derived"
    }
```

Derived columns (`category`, `duplicate_of`, `is_urgent`, normalized `order_ref`) exist
only in memory; nothing is written back. The CLI contract is the only persisted
artifact: `total_unique_messages`, `category_counts`, `urgent_message_ids`, `messages[]`.

### Persistence in practice

| Store | What | Lifetime |
|---|---|---|
| CSV upload (request body) | all messages | one HTTP request |
| `drafts._CACHE` | `message_id -> draft` | process lifetime, unbounded, never invalidated ⚠ |
| `out.json` | CLI report | file, overwritten per run |

---

## 3. Frontend — components and data flow

```mermaid
flowchart TD
    main[main.tsx] --> App

    subgraph App["App.tsx (state: result, loading, error)"]
        UploadForm -->|"handleSubmit(file, now?)"| apiAnalyze
        SummaryTiles
        CategoryBreakdown
        AttentionList
        MessagesTable
    end

    apiAnalyze["api.analyze()<br/>POST /api/analyze"] -->|AnalyzeResult| App
    App -->|"urgent_message_ids + messages"| AttentionList
    AttentionList -->|"onDraftClick"| apiDraft["api.requestDraft()<br/>POST /api/draft"]
    apiDraft -->|"Draft{blocked, warnings}"| AttentionList

    subgraph AttentionListState["AttentionList state"]
        drafts["drafts: Record&lt;id, string&gt;"]
        busy["busy: string | null"]
    end

    AttentionList --- AttentionListState

    format["format.ts<br/>formatPercent, formatCategory, formatDate"]
    AttentionList -.uses.-> format
    MessagesTable -.uses.-> format
    CategoryBreakdown -.uses.-> format
```

### What each component receives

| Component | Input | Emits | Test id |
|---|---|---|---|
| `UploadForm` | `loading` | `onSubmit(file, now?)` | `upload-input`, `analyze-button` |
| `SummaryTiles` | `total`, `urgent` | — | `urgent-count` |
| `CategoryBreakdown` | `counts`, `total` | — | — |
| `AttentionList` | `ids` (= urgent only ⚠), `messages` | draft request | `attention-row`, `draft-button`, `draft-text` ⚠ |
| `MessagesTable` | `messages` | — | — |

⚠ The list is fed `urgent_message_ids`, so high-severity messages **not yet overdue** never
appear — the opposite of what Sara asked for.
⚠ `draft-text` is a `<div>`, so it cannot be edited; `draft-approve`, `draft-warning` are missing.
⚠ Timing is `(Date.now() - received_at)` in wall-clock minutes, no business calendar, no ticking.

---

## 4. Sequence — upload and analyze

```mermaid
sequenceDiagram
    actor Sara
    participant UI as App / UploadForm
    participant API as FastAPI /api/analyze
    participant A as analysis
    participant I as ingest
    participant D as dedup
    participant O as orders
    participant C as classify
    participant U as urgency / sla
    participant L as LLM

    Sara->>UI: choose CSV
    UI->>API: POST multipart file (+ now?)
    API->>A: analyze(file, now, include_details=True, prefetch_drafts=True)
    A->>I: load_messages()
    I-->>A: DataFrame (one row per message)
    A->>O: extract_order_ref per row
    A->>D: mark_duplicates()
    D-->>A: duplicate_of per row
    A->>C: classify canonical rows only
    loop one request per message
        C->>L: chat/completions
        L-->>C: JSON category
    end
    A->>U: is_urgent per canonical row
    U-->>A: business hours waited (⚠ UTC, Mon–Fri)
    A->>L: prefetch draft per urgent message (⚠ quota)
    A-->>API: report
    API-->>UI: JSON
    UI->>Sara: tiles, categories, attention list, table
```

## 5. Sequence — live countdown and draft

```mermaid
sequenceDiagram
    actor Sara
    participant AL as AttentionList
    participant API as FastAPI /api/draft
    participant DR as drafts
    participant L as LLM

    loop every 60s (missing ⚠)
        AL->>AL: recompute minutes left (missing ⚠)
    end

    Sara->>AL: click "Draft reply"
    AL->>API: POST {message_id, customer_id, subject, body}
    API->>DR: generate()
    alt cached
        DR-->>API: cached draft
    else
        DR->>L: complete_text(prompt)
        L-->>DR: text
        DR-->>API: {draft, language:"en" ⚠, blocked:false, warnings:[]}
    end
    API-->>AL: draft
    AL->>Sara: draft shown read-only ⚠ (no edit, no approve, no blocked handling)
```

⚠ `generate()` hardcodes `language: "en"` and always `blocked: false`; no output validation,
so a promise of a refund would be displayed as-is. No timeout short enough to honour
"answer 200 blocked when the LLM is unavailable" — the client timeout is 30 s and errors
propagate as a 500.
