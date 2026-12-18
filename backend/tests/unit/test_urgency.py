from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.urgency import is_urgent

TEHRAN = timezone(timedelta(hours=3, minutes=30))


def tehran(y: int, mo: int, d: int, h: int, mi: int = 0) -> datetime:
    return datetime(y, mo, d, h, mi, tzinfo=TEHRAN)


def test_u_urg_1_exactly_two_hours_is_urgent() -> None:
    received = tehran(2026, 8, 22, 9)
    now = tehran(2026, 8, 22, 11)
    assert is_urgent("high", received, None, now, 2.0) is True


def test_u_urg_2_one_minute_short_not_urgent_and_answered_never() -> None:
    received = tehran(2026, 8, 22, 9)
    before = tehran(2026, 8, 22, 10, 59)
    assert is_urgent("high", received, None, before, 2.0) is False
    # answered late (after breach) is still handled, not urgent
    late_answer = tehran(2026, 8, 22, 15)
    now = tehran(2026, 8, 22, 16)
    assert is_urgent("high", received, late_answer, now, 2.0) is False
    # any non-empty answered_at marks it handled, even if later than now
    future_answer = tehran(2026, 8, 22, 17)
    assert is_urgent("high", received, future_answer, now, 2.0) is False


def test_u_urg_3_low_medium_and_whitespace() -> None:
    received = tehran(2026, 8, 17, 9)
    now = tehran(2026, 8, 22, 12)
    assert is_urgent("low", received, None, now, 2.0) is False
    assert is_urgent("medium", received, None, now, 2.0) is False
    assert is_urgent("high", received, None, now, 2.0) is True
