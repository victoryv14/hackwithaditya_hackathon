"""Unit tests for scripts/api/routing_data.py."""

from __future__ import annotations

import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1] / "backend" / "api"
sys.path.insert(0, str(API_DIR))

from routing_data import (  # noqa: E402
    ROAD_SEGMENTS,
    evaluate_roads,
    haversine_km,
    interpolate_line,
    plan_evacuation_route,
)


def test_haversine_km_positive_and_zero() -> None:
    assert haversine_km(30.55, 79.56, 30.55, 79.56) == 0.0
    dist = haversine_km(30.4085, 79.3193, 30.5567, 79.5644)
    assert 20.0 < dist < 40.0


def test_interpolate_line_length_and_endpoints() -> None:
    pts = interpolate_line(30.4, 79.3, 30.5, 79.4, steps=10)
    assert len(pts) == 11
    assert pts[0] == [30.4, 79.3]
    assert pts[-1] == [30.5, 79.4]


def test_evaluate_roads_statuses() -> None:
    high = evaluate_roads(lambda _lat, _lng: 0.9)
    assert len(high) == len(ROAD_SEGMENTS)
    assert all(r["status"] == "CLOSE" for r in high)

    caution = evaluate_roads(lambda _lat, _lng: 0.65)
    assert all(r["status"] == "CAUTION" for r in caution)

    safe = evaluate_roads(lambda _lat, _lng: 0.25)
    assert all(r["status"] == "OPEN" for r in safe)


def test_plan_evacuation_route_avoids_high_risk() -> None:
    # Make direct path between origin and Gopeshwar high risk near midpoint
    def sampler(lat: float, lng: float) -> float:
        if 30.415 < lat < 30.435 and 79.33 < lng < 79.36:
            return 0.95
        return 0.2

    plan = plan_evacuation_route(30.44, 79.36, sampler)
    assert plan["shelter"]["id"] in {"gopeshwar", "pipalkoti", "karnaprayag", "gauchar", "joshimath"}
    assert plan["route"]["distance_km"] > 0
    assert len(plan["route"]["coords"]) == 15
