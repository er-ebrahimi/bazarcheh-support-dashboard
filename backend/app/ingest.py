"""Loading the support-system CSV export into a DataFrame."""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import IO

import pandas as pd

TEHRAN_TZ = timezone(timedelta(hours=3, minutes=30))
_DIGIT_TRANSLATION = str.maketrans(
    "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"
)
_JALALI_RE = re.compile(
    r"^\s*(\d{4})/(\d{1,2})/(\d{1,2})"
    r"(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*$"
)

COLUMNS: list[str] = [
    "message_id",
    "customer_id",
    "channel",
    "received_at",
    "answered_at",
    "subject",
    "body",
    "order_ref",
    "severity_hint",
]


def _jalali_to_gregorian(jy: int, jm: int, jd: int) -> tuple[int, int, int]:
    """Convert a Jalali date to Gregorian (standard Borkowski algorithm)."""
    jy += 1595
    days = (
        -355668
        + 365 * jy
        + (jy // 33) * 8
        + ((jy % 33) + 3) // 4
        + jd
    )
    if jm < 7:
        days += (jm - 1) * 31
    else:
        days += (jm - 1) * 30 + 6
    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * (days // 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1
    leap = gy % 4 == 0 and (gy % 100 != 0 or gy % 400 == 0)
    month_lengths = [31, 29 if leap else 28, 31, 30, 31, 30,
                     31, 31, 30, 31, 30, 31]
    gm = 1
    for gm in range(1, 13):
        if gd <= month_lengths[gm - 1]:
            break
        gd -= month_lengths[gm - 1]
    return gy, gm, gd


def _parse_timestamp(raw: str) -> pd.Timestamp:
    text = (raw or "").translate(_DIGIT_TRANSLATION).strip()
    if not text:
        return pd.NaT
    match = _JALALI_RE.match(text)
    if match is not None:
        jy, jm, jd = (int(part) for part in match.group(1, 2, 3))
        hour = int(match.group(4) or 0)
        minute = int(match.group(5) or 0)
        second = int(match.group(6) or 0)
        if 1300 <= jy <= 1500:
            gy, gm, gd = _jalali_to_gregorian(jy, jm, jd)
            local = datetime(
                gy, gm, gd, hour, minute, second, tzinfo=TEHRAN_TZ
            )
            return pd.Timestamp(local.astimezone(timezone.utc))
    return pd.to_datetime(text, errors="coerce", utc=True, format="ISO8601")


def parse_timestamps(values: pd.Series) -> pd.Series:
    """Parse export timestamps (ISO-8601 UTC or Tehran Jalali) into UTC."""
    parsed = [_parse_timestamp(value) for value in values]
    return pd.Series(parsed, index=values.index, dtype="datetime64[ns, UTC]")


def load_messages(source: str | Path | IO[bytes] | IO[str]) -> pd.DataFrame:
    """Read a support export and return one row per message, in file order."""
    df = pd.read_csv(source, dtype=str, keep_default_na=False)

    missing = [c for c in COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"export is missing columns: {', '.join(missing)}")

    df = df[COLUMNS].fillna("")
    for col in ("message_id", "customer_id", "channel", "order_ref", "severity_hint"):
        df[col] = df[col].str.strip()
    df["severity_hint"] = df["severity_hint"].str.lower()

    df = df[df["message_id"] != ""]

    df["received_at"] = parse_timestamps(df["received_at"])
    df["answered_at"] = parse_timestamps(df["answered_at"])

    # discard malformed rows
    df = df.dropna(subset=["received_at"])

    return df.reset_index(drop=True)
