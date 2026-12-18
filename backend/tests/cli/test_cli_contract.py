from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pandas as pd

REPO = Path(__file__).resolve().parents[3]
BACKEND = REPO / "backend"
FIXTURE = BACKEND / "tests" / "fixtures" / "edge_messages.csv"
NOW = "2026-08-22T08:00:00Z"


def _run_cli(out: Path) -> subprocess.CompletedProcess[str]:
    env = dict(os.environ)
    env.pop("LLM_BASE_URL", None)
    env["URGENT_SLA_BUSINESS_HOURS"] = "2"
    return subprocess.run(
        [
            sys.executable, "-m", "app.cli", "analyze",
            "--input", str(FIXTURE),
            "--output", str(out),
            "--now", NOW,
        ],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
    )


def test_c_cli_1_exits_zero_and_writes_utf8_json(tmp_path: Path) -> None:
    out = tmp_path / "out.json"
    proc = _run_cli(out)
    assert proc.returncode == 0, proc.stderr
    assert out.exists()
    report = json.loads(out.read_text(encoding="utf-8"))
    assert isinstance(report, dict)


def test_c_cli_2_exact_output_schema(tmp_path: Path) -> None:
    out = tmp_path / "out.json"
    assert _run_cli(out).returncode == 0
    report = json.loads(out.read_text(encoding="utf-8"))
    assert set(report) == {
        "total_unique_messages", "category_counts",
        "urgent_message_ids", "messages",
    }
    assert len(report["messages"]) == 20
    for item in report["messages"]:
        assert set(item) == {
            "message_id", "category", "is_urgent", "order_ref", "duplicate_of",
        }


def test_c_cli_3_urgent_ids_follow_business_calendar(tmp_path: Path) -> None:
    out = tmp_path / "out.json"
    assert _run_cli(out).returncode == 0
    report = json.loads(out.read_text(encoding="utf-8"))
    assert report["urgent_message_ids"] == [
        "M-DUP-1", "M-EXACT", "M-OLD", "M-THURSDAY",
    ]
    by_id = {m["message_id"]: m for m in report["messages"]}
    assert by_id["M-DUP-2"]["duplicate_of"] == "M-DUP-1"
    assert by_id["M-DUP-2"]["is_urgent"] is False
    assert by_id["M-ALMOST"]["is_urgent"] is False
    assert by_id["M-EXACT"]["is_urgent"] is True


def test_c_cli_4_predictions_csv_matches_eval_export() -> None:
    predictions = REPO / "predictions.csv"
    eval_csv = REPO / "data" / "eval_messages.csv"
    assert predictions.exists(), "predictions.csv deliverable missing"
    lines = predictions.read_text(encoding="utf-8").strip().splitlines()
    assert lines[0] == "message_id,category,is_urgent"
    eval_rows = pd.read_csv(eval_csv, dtype=str, keep_default_na=False)
    eval_rows = eval_rows[eval_rows["message_id"].str.strip() != ""]
    assert len(lines) - 1 == len(eval_rows)
    for line in lines[1:]:
        parts = line.split(",")
        assert len(parts) == 3
        assert parts[1] in {
            "delivery", "payment", "refund", "product_quality", "account",
            "other",
        }
        assert parts[2] in {"true", "false"}


def test_c_cli_5_compose_sla_is_two_hours() -> None:
    compose = (REPO / "docker-compose.yml").read_text(encoding="utf-8")
    match = re.search(
        r"URGENT_SLA_BUSINESS_HOURS\s*:\s*['\"]?([0-9.]+)['\"]?", compose
    )
    assert match is not None
    assert float(match.group(1)) == 2.0
