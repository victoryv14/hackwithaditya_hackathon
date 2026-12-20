"""Unit tests for compute_rainfall_trigger and classify_score in susceptibility_api.py."""

from __future__ import annotations

import os
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1] / "backend" / "api"
sys.path.insert(0, str(API_DIR))
os.environ.setdefault("JWT_SECRET", "test-secret-key-for-pytest-only-123456")

from susceptibility_api import classify_score, compute_rainfall_trigger  # noqa: E402

THRESHOLDS = {"rain_1d_mm": 18.64, "rain_3d_mm": 40.08, "rain_7d_mm": 72.34}


def test_classify_score_tiers() -> None:
    assert classify_score(0.10)[0] == "VERY_LOW"
    assert classify_score(0.30)[0] == "LOW"
    assert classify_score(0.50)[0] == "MODERATE"
    assert classify_score(0.70)[0] == "HIGH"
    assert classify_score(0.90)[0] == "VERY_HIGH"


def test_compute_rainfall_trigger_dry_watch_critical() -> None:
    dry = compute_rainfall_trigger(0.35, 0, 0, 0, THRESHOLDS, duration_h=24, rain_mm=0)
    assert dry["trigger_level"] == "NONE"
    assert dry["dynamic_score"] == 0.35

    watch = compute_rainfall_trigger(0.45, 25, 25, 25, THRESHOLDS, duration_h=24, rain_mm=25)
    assert watch["trigger_level"] == "WATCH"
    assert watch["dynamic_score"] > 0.45

    crit = compute_rainfall_trigger(0.75, 150, 150, 150, THRESHOLDS, duration_h=24, rain_mm=150)
    assert crit["trigger_level"] == "CRITICAL"
    assert 0.75 < crit["dynamic_score"] <= 1.0
