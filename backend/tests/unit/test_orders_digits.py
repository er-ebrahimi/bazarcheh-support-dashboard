from __future__ import annotations

from app.orders import extract_order_ref, find_order_ref


def test_u_ord_1_prefix_upper_cased() -> None:
    assert extract_order_ref("BZ-48219", "") == "BZ-48219"
    assert extract_order_ref("bz-48219", "") == "BZ-48219"
    assert extract_order_ref("Bz-0012", "") == "BZ-0012"


def test_u_ord_2_persian_and_arabic_digits() -> None:
    assert extract_order_ref("BZ-۴۸۲۱۹", "") == "BZ-48219"
    assert extract_order_ref("", "سفارش من BZ-٤٨٢١٩ است") == "BZ-48219"


def test_u_ord_3_field_wins_and_body_fallback() -> None:
    assert extract_order_ref("BZ-111", "order BZ-222") == "BZ-111"
    assert extract_order_ref("", "my order bz-222 is late") == "BZ-222"


def test_u_ord_4_missing_or_malformed_is_none() -> None:
    assert find_order_ref("no order mentioned") is None
    assert find_order_ref("BZ-") is None
    assert find_order_ref("BZ-abc") is None
    assert find_order_ref("order 12345") is None
    assert find_order_ref(None) is None
