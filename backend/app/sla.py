"""Business-hours arithmetic for the support SLA (Tehran calendar)."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone

BUSINESS_START = time(9, 0)
BUSINESS_END = time(17, 0)
# Saturday=5, Sunday=6, Monday=0, Tuesday=1, Wednesday=2 in datetime.weekday()
BUSINESS_WEEKDAYS = frozenset({5, 6, 0, 1, 2})
TEHRAN_TZ = timezone(timedelta(hours=3, minutes=30))

# Official holidays for 1405, converted to Gregorian dates.
_HOLIDAY_DATES: tuple[tuple[int, int, int], ...] = (
    (2026, 3, 21),   # 1405/01/01
    (2026, 3, 22),   # 1405/01/02
    (2026, 3, 23),   # 1405/01/03
    (2026, 3, 24),   # 1405/01/04
    (2026, 4, 1),    # 1405/01/12
    (2026, 4, 2),    # 1405/01/13
    (2026, 4, 14),   # 1405/01/25
    (2026, 5, 28),   # 1405/03/07
    (2026, 6, 4),    # 1405/03/14
    (2026, 6, 5),    # 1405/03/15
    (2026, 6, 26),   # 1405/04/05
    (2026, 6, 27),   # 1405/04/06
    (2026, 8, 6),    # 1405/05/15
    (2026, 8, 14),   # 1405/05/23
    (2026, 8, 16),   # 1405/05/25
    (2026, 8, 23),   # 1405/06/01
    (2026, 9, 1),    # 1405/06/10
    (2026, 11, 15),  # 1405/08/24
    (2026, 12, 24),  # 1405/10/03
    (2027, 1, 7),    # 1405/10/17
    (2027, 1, 25),   # 1405/11/05
    (2027, 2, 11),   # 1405/11/22
    (2027, 3, 1),    # 1405/12/10
    (2027, 3, 11),   # 1405/12/20
    (2027, 3, 12),   # 1405/12/21
    (2027, 3, 20),   # 1405/12/29
)
HOLIDAYS = frozenset(date(y, m, d) for y, m, d in _HOLIDAY_DATES)


def _to_tehran(ts: datetime) -> datetime:
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return ts.astimezone(TEHRAN_TZ)


def is_business_day(day: datetime) -> bool:
    local = _to_tehran(day)
    return local.weekday() in BUSINESS_WEEKDAYS and local.date() not in HOLIDAYS


def business_seconds_between(start: datetime, end: datetime) -> float:
    """Business seconds in the half-open interval ``[start, end)``."""
    if end <= start:
        return 0.0
    start_local = _to_tehran(start)
    end_local = _to_tehran(end)

    total = timedelta(0)
    day = start_local.date()
    last = end_local.date()
    while day <= last:
        weekday = day.weekday()
        if weekday in BUSINESS_WEEKDAYS and day not in HOLIDAYS:
            opens = datetime.combine(day, BUSINESS_START, tzinfo=TEHRAN_TZ)
            closes = datetime.combine(day, BUSINESS_END, tzinfo=TEHRAN_TZ)
            lo = max(opens, start_local)
            hi = min(closes, end_local)
            if hi > lo:
                total += hi - lo
        day += timedelta(days=1)
    return total.total_seconds()


def business_hours_between(start: datetime, end: datetime) -> float:
    """Business hours in the half-open interval ``[start, end)``."""
    return business_seconds_between(start, end) / 3600.0
