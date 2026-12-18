"""Duplicate detection: the same customer resending the same text."""
from __future__ import annotations

import re
import unicodedata

import pandas as pd

_WHITESPACE = re.compile(r"\s+")
_TRAILING_PUNCT = ".,!?;:؟،؛…\"'«»()[]{}"
_DIGIT_TRANSLATION = str.maketrans(
    "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩",
    "01234567890123456789",
)
_LETTER_TRANSLATION = str.maketrans(
    {"ي": "ی", "ى": "ی", "ك": "ک", "ة": "ه", "\u200c": " ", "\u200d": " "}
)


def normalize_body(text: str) -> str:
    """Canonical form of a message body used for duplicate comparison.

    Folds Persian/Arabic letter and digit variants, treats ZWNJ as a word
    separator like a space, collapses whitespace, trims trailing punctuation,
    and lower-cases.
    """
    text = unicodedata.normalize("NFC", text or "")
    text = text.translate(_DIGIT_TRANSLATION).translate(_LETTER_TRANSLATION)
    text = _WHITESPACE.sub(" ", text)
    text = text.strip().lower().rstrip(_TRAILING_PUNCT + " ")
    return text


def dedup_key(customer_id: str, body: str) -> str:
    return f"{(customer_id or '').strip()}|{normalize_body(body)}"


def mark_duplicates(df: pd.DataFrame) -> pd.Series:
    """Return a Series (aligned to ``df``) with the canonical message_id for
    duplicates and ``None`` for canonical messages.

    The earliest received message in each group is canonical; ties keep file
    order.
    """
    keys = [dedup_key(c, b) for c, b in zip(df["customer_id"], df["body"])]
    order = df.assign(_key=keys, _pos=range(len(df))).sort_values(
        ["received_at", "_pos"], kind="stable"
    )

    canonical_for_key: dict[str, str] = {}
    duplicate_of: dict[int, str | None] = {}
    for idx, key, message_id in zip(order.index, order["_key"], order["message_id"]):
        if key in canonical_for_key:
            duplicate_of[idx] = canonical_for_key[key]
        else:
            canonical_for_key[key] = message_id
            duplicate_of[idx] = None

    return pd.Series([duplicate_of[i] for i in df.index], index=df.index, dtype=object)
