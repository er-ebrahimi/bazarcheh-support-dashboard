from __future__ import annotations

from datetime import datetime, timezone

from app.sla import business_hours_between


def _utc(*args: int) -> datetime:
    return datetime(*args, tzinfo=timezone.utc)


def test_business_hours_within_one_day() -> None:
    # Monday 2026-10-26, 10:00 -> 13:30
    assert business_hours_between(_utc(2026, 10, 26, 10, 0), _utc(2026, 10, 26, 13, 30)) == 3.5


def test_business_hours_skip_weekend() -> None:
    # Fri 16:00Z (=19:30 Tehran, closed) -> Mon 10:00Z (=13:30 Tehran):
    # Sat 8h + Sun 8h + Mon 09:00-13:30 4.5h = 20.5 hours
    start = _utc(2026, 10, 23, 16, 0)
    end = _utc(2026, 10, 26, 10, 0)
    assert business_hours_between(start, end) == 20.5


def test_business_hours_empty_interval() -> None:
    t = _utc(2026, 10, 26, 10, 0)
    assert business_hours_between(t, t) == 0.0
