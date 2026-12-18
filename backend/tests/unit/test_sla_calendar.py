from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from app.sla import business_hours_between

TEHRAN = timezone(timedelta(hours=3, minutes=30))


def tehran(y: int, mo: int, d: int, h: int, mi: int = 0) -> datetime:
    return datetime(y, mo, d, h, mi, tzinfo=TEHRAN)


def utc(y: int, mo: int, d: int, h: int, mi: int = 0) -> datetime:
    return datetime(y, mo, d, h, mi, tzinfo=timezone.utc)


def test_u_sla_1_single_business_hour() -> None:
    # Sat 2026-08-22 09:00 -> 10:00 Tehran
    start = tehran(2026, 8, 22, 9)
    end = tehran(2026, 8, 22, 10)
    assert business_hours_between(start, end) == pytest.approx(1.0)


def test_u_sla_2_thursday_stalls_until_saturday() -> None:
    thu_evening = tehran(2026, 8, 20, 16)
    sat_open = tehran(2026, 8, 22, 9)
    sat_11 = tehran(2026, 8, 22, 11)
    assert business_hours_between(thu_evening, sat_open) == 0.0
    assert business_hours_between(sat_open, sat_11) == pytest.approx(2.0)


def test_u_sla_3_weekdays_sat_to_wed_only() -> None:
    # Thursday and Friday are closed
    assert business_hours_between(tehran(2026, 8, 20, 9),
                                  tehran(2026, 8, 20, 17)) == 0.0
    assert business_hours_between(tehran(2026, 8, 21, 9),
                                  tehran(2026, 8, 21, 17)) == 0.0
    # Saturday, Monday and Wednesday are open (Sun 2026-08-23 is a holiday)
    for day in (22, 24, 26):
        assert business_hours_between(
            tehran(2026, 8, day, 9), tehran(2026, 8, day, 10)
        ) == pytest.approx(1.0)


def test_u_sla_4_holidays_contribute_zero() -> None:
    # Nowruz 1405/01/01..04 = 2026-03-21..24; 1405/01/12..13 = Apr 1..2
    for y, m, d in ((2026, 3, 21), (2026, 3, 22), (2026, 3, 23),
                    (2026, 3, 24), (2026, 4, 1), (2026, 4, 2)):
        assert business_hours_between(
            tehran(y, m, d, 9), tehran(y, m, d, 17)
        ) == 0.0
    # Saturday after Nowruz (2026-03-28) is open again
    assert business_hours_between(
        tehran(2026, 3, 28, 9), tehran(2026, 3, 28, 10)
    ) == pytest.approx(1.0)


def test_u_sla_5_anchor_and_nowruz_gap() -> None:
    # 1405/01/01 is a Saturday: 2026-03-21
    assert datetime(2026, 3, 21).weekday() == 5
    # Thu 2026-03-19 16:00 Tehran -> Wed 2026-03-25 09:00 Tehran: all closed
    start = tehran(2026, 3, 19, 16)
    end = tehran(2026, 3, 25, 9)
    assert business_hours_between(start, end) == 0.0
    # The next hour on Wed 2026-03-25 is business time
    assert business_hours_between(end, tehran(2026, 3, 25, 10)) == \
        pytest.approx(1.0)


def test_u_sla_6_boundaries_and_reverse_interval() -> None:
    assert business_hours_between(tehran(2026, 8, 22, 12),
                                  tehran(2026, 8, 22, 10)) == 0.0
    assert business_hours_between(
        tehran(2026, 8, 22, 9), tehran(2026, 8, 22, 17)
    ) == pytest.approx(8.0)
    # Starting exactly at closing time counts 0 for that day
    assert business_hours_between(
        tehran(2026, 8, 22, 17), tehran(2026, 8, 23, 9)
    ) == 0.0
    # Overnight from Sat 17:00 until Mon 10:00 (Sun is a holiday) = 1 hour
    assert business_hours_between(
        tehran(2026, 8, 22, 17), tehran(2026, 8, 24, 10)
    ) == pytest.approx(1.0)


def test_u_sla_7_utc_crossing_midnight_uses_tehran() -> None:
    # Fri 2026-08-21 20:30Z == Sat 2026-08-22 00:00 Tehran
    start = utc(2026, 8, 21, 20, 30)
    end = utc(2026, 8, 22, 7, 30)  # Sat 11:00 Tehran
    assert business_hours_between(start, end) == pytest.approx(2.0)
    # Sat 00:00Z is 03:30 Tehran, still before opening
    assert business_hours_between(
        utc(2026, 8, 22, 0), utc(2026, 8, 22, 5, 30)
    ) == 0.0
