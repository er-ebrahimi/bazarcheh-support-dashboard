from __future__ import annotations

import json

import httpx
import pandas as pd
import pytest

from app.classify import classify_keywords, classify_messages
from app.config import Settings
from app.llm import LLMClient, MessageToClassify


def _settings_no_llm() -> Settings:
    return Settings(
        urgent_sla_business_hours=2.0,
        llm_base_url=None,
        llm_api_key=None,
        llm_model="unused",
        llm_timeout_seconds=1.0,
    )


def _settings_with_llm() -> Settings:
    return Settings(
        urgent_sla_business_hours=2.0,
        llm_base_url="http://stub.invalid",
        llm_api_key=None,
        llm_model="unused",
        llm_timeout_seconds=1.0,
    )


def test_u_cls_1_persian_keywords_match_after_normalization() -> None:
    # Arabic yeh/kaf variant of the Persian delivery keyword
    assert classify_keywords("", "پيك سفارش") == "delivery"


def test_u_cls_2_refund_intent_beats_delivery_words() -> None:
    text = "The parcel never arrived, I want my money back"
    assert classify_keywords("", text) == "refund"


def test_u_cls_3_other_and_finglish() -> None:
    assert classify_keywords("", "What are your working hours?") == "other"
    assert classify_keywords("", "salam bagam ersal nashode") == "delivery"
    assert classify_keywords("", "bargasht pool") == "refund"
    assert classify_keywords("", "pardakht kardam") == "payment"


def test_u_cls_4_fallback_makes_no_network_calls() -> None:
    df = pd.DataFrame(
        {
            "message_id": ["M1", "M2"],
            "subject": ["Refund", "Hello"],
            "body": ["Where is my refund?", "Just saying hello"],
        }
    )
    out = classify_messages(df, _settings_no_llm())
    assert out.tolist() == ["refund", "other"]


def test_u_cls_5_missing_llm_result_uses_keyword_fallback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(LLMClient, "classify", lambda self, messages: {})
    df = pd.DataFrame(
        {
            "message_id": ["M1", "M2"],
            "subject": ["Refund", "Hello"],
            "body": ["Where is my refund?", "Just saying hello"],
        }
    )
    out = classify_messages(df, _settings_with_llm())
    assert out.tolist() == ["refund", "other"]


def test_u_cls_6_llm_client_skips_invalid_batch_entries(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fake_batch(
        self: LLMClient,
        http_client: httpx.Client,
        messages: list[MessageToClassify],
    ) -> str:
        return (
            "["
            '{"message_id": "U-CLS-6-A", "category": "nonsense"},'
            '{"message_id": "U-CLS-6-B"},'
            '{"message_id": "U-CLS-6-C", "category": "delivery", '
            '"severity": "LOW"},'
            '"not an object"'
            "]"
        )

    monkeypatch.setattr(LLMClient, "_complete_batch", fake_batch)
    messages = [
        MessageToClassify(mid, "", "")
        for mid in ("U-CLS-6-A", "U-CLS-6-B", "U-CLS-6-C")
    ]
    out = LLMClient(_settings_with_llm()).classify(messages)
    assert list(out) == ["U-CLS-6-C"]
    assert out["U-CLS-6-C"].category == "delivery"
    assert out["U-CLS-6-C"].severity == "low"


def test_u_cls_7_llm_client_failure_falls_back_to_keywords(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail(
        self: LLMClient, messages: list[MessageToClassify]
    ) -> dict[str, object]:
        raise httpx.ConnectError("down")

    monkeypatch.setattr(LLMClient, "classify", fail)
    df = pd.DataFrame(
        {
            "message_id": ["M1", "M2"],
            "subject": ["Payment issue", "Order status"],
            "body": ["Card was charged twice", "Where is my parcel?"],
        }
    )
    out = classify_messages(df, _settings_with_llm())
    assert out.tolist() == ["payment", "delivery"]


def test_u_cls_8_llm_client_skips_failed_batches(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def boom(
        self: LLMClient,
        http_client: httpx.Client,
        messages: list[MessageToClassify],
    ) -> str:
        raise httpx.ReadTimeout("timed out")

    monkeypatch.setattr(LLMClient, "_complete_batch", boom)
    out = LLMClient(_settings_with_llm()).classify(
        [MessageToClassify("U-CLS-8", "", "")]
    )
    assert out == {}


def test_u_cls_9_llm_client_batches_requests(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    batches: list[int] = []

    def fake_batch(
        self: LLMClient,
        http_client: httpx.Client,
        messages: list[MessageToClassify],
    ) -> str:
        batches.append(len(messages))
        return json.dumps(
            [
                {"message_id": m.message_id, "category": "other"}
                for m in messages
            ]
        )

    monkeypatch.setattr(LLMClient, "_complete_batch", fake_batch)
    messages = [
        MessageToClassify(f"U-CLS-9-{i}", "", "") for i in range(21)
    ]
    out = LLMClient(_settings_with_llm()).classify(messages)
    assert sorted(batches) == [1, 20]
    assert len(out) == 21


def test_u_cls_10_llm_client_strips_code_fences(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fenced(
        self: LLMClient,
        http_client: httpx.Client,
        messages: list[MessageToClassify],
    ) -> str:
        return (
            "```json\n"
            '[{"message_id": "U-CLS-10", "category": "account"}]\n'
            "```"
        )

    monkeypatch.setattr(LLMClient, "_complete_batch", fenced)
    out = LLMClient(_settings_with_llm()).classify(
        [MessageToClassify("U-CLS-10", "", "")]
    )
    assert out["U-CLS-10"].category == "account"
