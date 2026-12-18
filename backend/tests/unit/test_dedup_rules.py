from __future__ import annotations

import pandas as pd

from app.dedup import mark_duplicates, normalize_body


def _df(
    ids: list[str],
    customers: list[str],
    bodies: list[str],
    times: list[str],
) -> pd.DataFrame:
    return pd.DataFrame(
        {
            "message_id": ids,
            "customer_id": customers,
            "body": bodies,
            "received_at": pd.to_datetime(times, utc=True),
        }
    )


def test_u_ded_1_whitespace_case_newline_resend() -> None:
    df = _df(
        ["M1", "M2"],
        ["C1", "C1"],
        ["Hello there, HELP me", "  hello   there, help me\n"],
        ["2026-08-17T05:30:00Z", "2026-08-17T06:00:00Z"],
    )
    assert mark_duplicates(df).tolist() == [None, "M1"]


def test_u_ded_2_zwnj_and_arabic_letters_fold() -> None:
    df = _df(
        ["M1", "M2"],
        ["C1", "C1"],
        ["سلام، می‌خواهم کمک بگیرم", "سلام، مي خواهم كمك بگيرم"],
        ["2026-08-17T05:30:00Z", "2026-08-17T06:00:00Z"],
    )
    assert mark_duplicates(df).tolist() == [None, "M1"]


def test_u_ded_3_persian_and_arabic_digits_fold() -> None:
    assert normalize_body("BZ-۴۸۲۱۹") == normalize_body("bz-48219")
    assert normalize_body("BZ-٤٨٢١٩") == normalize_body("BZ-48219")


def test_u_ded_4_trailing_punctuation_ignored() -> None:
    df = _df(
        ["M1", "M2", "M3"],
        ["C1", "C1", "C1"],
        ["Where is my order?", "where is my order", "Where is my order!"],
        [
            "2026-08-17T05:30:00Z",
            "2026-08-17T06:00:00Z",
            "2026-08-17T07:00:00Z",
        ],
    )
    assert mark_duplicates(df).tolist() == [None, "M1", "M1"]


def test_u_ded_5_earliest_is_canonical_ties_keep_file_order() -> None:
    body = "same text"
    df = _df(
        ["M_LATE", "M_FIRST", "M_SECOND"],
        ["C1", "C1", "C1"],
        [body, body, body],
        [
            "2026-08-17T08:05:00Z",
            "2026-08-17T08:00:00Z",
            "2026-08-17T08:00:00Z",
        ],
    )
    assert mark_duplicates(df).tolist() == ["M_FIRST", None, "M_FIRST"]


def test_u_ded_6_same_text_different_customer_not_dup() -> None:
    df = _df(
        ["M1", "M2"],
        ["C1", "C2"],
        ["Where is my parcel?", "Where is my parcel?"],
        ["2026-08-17T05:30:00Z", "2026-08-17T06:00:00Z"],
    )
    assert mark_duplicates(df).tolist() == [None, None]
