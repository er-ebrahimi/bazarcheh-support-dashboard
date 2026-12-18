from __future__ import annotations

from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import api
from app.api import app
from app.llm import LLMClient

client = TestClient(app)

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "edge_messages.csv"
NOW = "2026-08-22T08:00:00Z"
CONTRACT_KEYS = {"message_id", "draft", "language", "blocked", "warnings"}


def _upload(path: Path | None = None, data: bytes | None = None,
            now: str = NOW) -> object:
    if path is not None:
        content = path.read_bytes()
        name = path.name
    else:
        content = data or b""
        name = "input.csv"
    return client.post(
        "/api/analyze",
        params={"now": now},
        files={"file": (name, content, "text/csv")},
    )


def test_i_api_1_health() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_i_api_2_analyze_includes_attention() -> None:
    response = _upload(FIXTURE)
    assert response.status_code == 200
    body = response.json()
    for key in ("total_unique_messages", "category_counts",
                "urgent_message_ids", "messages"):
        assert key in body
    assert "attention" in body


def test_i_api_3_order_refs_and_duplicates_normalized() -> None:
    body = _upload(FIXTURE).json()
    by_id = {m["message_id"]: m for m in body["messages"]}
    assert by_id["M-ORD-FA"]["order_ref"] == "BZ-55555"
    assert by_id["M-ORD-AR"]["order_ref"] == "BZ-55556"
    assert by_id["M-ORD-NONE"]["order_ref"] is None
    assert by_id["M-ORD-LOWER"]["order_ref"] == "BZ-123"
    assert by_id["M-DUP-2"]["duplicate_of"] == "M-DUP-1"
    assert body["total_unique_messages"] == 19
    attention_ids = [a["message_id"] for a in body["attention"]]
    assert "M-DUP-2" not in attention_ids


def test_i_api_4_attention_members_order_and_fields() -> None:
    body = _upload(FIXTURE).json()
    attention = body["attention"]
    ids = [a["message_id"] for a in attention]
    assert ids == ["M-OLD", "M-DUP-1", "M-THURSDAY", "M-EXACT", "M-ALMOST"]
    minutes = {a["message_id"]: a["business_minutes_left"] for a in attention}
    assert minutes == {
        "M-OLD": -1470,
        "M-DUP-1": -1455,
        "M-THURSDAY": -30,
        "M-EXACT": 0,
        "M-ALMOST": 1,
    }
    required = {
        "message_id", "received_at", "answered_at", "subject", "body",
        "customer_id", "order_ref", "category", "business_minutes_left",
    }
    for item in attention:
        assert required.issubset(item.keys())


def test_i_api_5_validation_errors() -> None:
    assert _upload(data=b"").status_code == 400
    bad_now = client.post(
        "/api/analyze",
        params={"now": "not-a-date"},
        files={"file": ("x.csv", b"a,b\n1,2\n", "text/csv")},
    )
    assert bad_now.status_code == 400
    missing_cols = _upload(data=b"foo,bar\n1,2\n")
    assert missing_cols.status_code == 400


def test_i_api_6_analyze_never_generates_drafts(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LLM_BASE_URL", "http://stub.invalid")
    monkeypatch.setattr(LLMClient, "classify", lambda self, messages: {})
    calls: list[str] = []

    def spy(self: LLMClient, prompt: str) -> str:
        calls.append(prompt)
        return "ok"

    monkeypatch.setattr(LLMClient, "complete_text", spy)
    response = _upload(FIXTURE)
    assert response.status_code == 200
    assert calls == [], "drafts were generated during analyze"


def test_i_api_7_draft_no_llm_blocked() -> None:
    response = client.post(
        "/api/draft",
        json={"message_id": "I-API-7", "customer_id": "C1",
              "subject": "Order", "body": "Where is my order?"},
    )
    assert response.status_code == 200
    body = response.json()
    assert set(body) == CONTRACT_KEYS
    assert body["message_id"] == "I-API-7"
    assert body["language"] == "en"
    assert body["blocked"] is True
    assert body["draft"] == ""
    assert body["warnings"]


def test_i_api_8_promise_draft_is_blocked(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LLM_BASE_URL", "http://stub.invalid")
    monkeypatch.setattr(
        LLMClient, "complete_text",
        lambda self, prompt: "We will refund your money within 24 hours.",
    )
    response = client.post(
        "/api/draft",
        json={"message_id": "I-API-8", "customer_id": "C1",
              "subject": "Refund", "body": "I want my refund"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["blocked"] is True
    assert body["draft"] == ""
    assert body["warnings"]


def test_i_api_9_safe_persian_draft_passes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LLM_BASE_URL", "http://stub.invalid")
    safe = "سلام، درخواست شما را بررسی می‌کنیم و به‌زودی پاسخ می‌دهیم."
    monkeypatch.setattr(LLMClient, "complete_text", lambda self, prompt: safe)
    response = client.post(
        "/api/draft",
        json={"message_id": "I-API-9", "customer_id": "C1",
              "subject": "مشکل", "body": "سلام، پرداخت من مشکل دارد"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["blocked"] is False
    assert body["draft"] == safe
    assert body["language"] == "fa"


def test_i_api_10_draft_contract_and_same_origin_proxy() -> None:
    response = client.post(
        "/api/draft",
        json={"message_id": "I-API-10", "customer_id": "C1",
              "subject": "Hello", "body": "Hello there"},
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert set(response.json()) == CONTRACT_KEYS
    nginx = (Path(__file__).resolve().parents[3] / "frontend" / "nginx.conf"
             ).read_text(encoding="utf-8")
    assert "location /api/" in nginx
    assert "proxy_pass http://backend:8000" in nginx


def test_i_api_11_llm_timeout_returns_blocked(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LLM_BASE_URL", "http://stub.invalid")

    def timeout(self: LLMClient, prompt: str) -> str:
        raise httpx.ReadTimeout("timed out")

    monkeypatch.setattr(LLMClient, "complete_text", timeout)
    response = client.post(
        "/api/draft",
        json={"message_id": "I-API-11", "customer_id": "C1",
              "subject": "Order", "body": "Where is my order?"},
    )
    assert response.status_code == 200
    body = response.json()
    assert set(body) == CONTRACT_KEYS
    assert body["blocked"] is True
    assert body["draft"] == ""


def test_i_api_12_classify_failure_falls_back_to_keywords(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LLM_BASE_URL", "http://stub.invalid")

    def fail(
        self: LLMClient, messages: list[object]
    ) -> dict[str, object]:
        raise httpx.ConnectError("down")

    monkeypatch.setattr(LLMClient, "classify", fail)
    response = _upload(FIXTURE)
    assert response.status_code == 200
    by_id = {m["message_id"]: m for m in response.json()["messages"]}
    assert by_id["M-FA"]["category"] == "payment"
    assert by_id["M-INTENT-REFUND"]["category"] == "refund"


def test_i_api_13_upload_size_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(api, "MAX_UPLOAD_BYTES", 10)
    response = _upload(data=b"a" * 11)
    assert response.status_code == 413
