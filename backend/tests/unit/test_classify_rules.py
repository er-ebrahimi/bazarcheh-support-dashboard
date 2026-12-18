from __future__ import annotations

import pandas as pd

from app.classify import classify_keywords, classify_messages
from app.config import Settings


def _settings_no_llm() -> Settings:
    return Settings(
        urgent_sla_business_hours=2.0,
        llm_base_url=None,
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
