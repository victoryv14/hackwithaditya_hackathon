"""Chamoli shelters, district road segments, and risk-avoiding evacuation routing."""

from __future__ import annotations

import math
from typing import Any, Callable

# Real Chamoli district relief shelters (WGS84)
SHELTERS: list[dict[str, Any]] = [
    {"id": "gopeshwar", "name": "Gopeshwar District Relief Centre", "lat": 30.4085, "lng": 79.3193, "capacity": 600},
    {"id": "karnaprayag", "name": "Karnaprayag Relief Shelter", "lat": 30.2584, "lng": 79.2187, "capacity": 500},
    {"id": "gauchar", "name": "Gauchar Safe Ground", "lat": 30.2916, "lng": 79.1566, "capacity": 800},
    {"id": "pipalkoti", "name": "Pipalkoti Community Shelter", "lat": 30.4368, "lng": 79.4293, "capacity": 350},
    {"id": "joshimath", "name": "Joshimath Relief Hub", "lat": 30.5567, "lng": 79.5644, "capacity": 450},
]

# Chamoli key road segments along the Alaknanda valley corridor
ROAD_SEGMENTS: list[dict[str, Any]] = [
    {"id": "ch-gau-kar", "name": "Chamoli: Gauchar - Karnaprayag", "start": [30.2916, 79.1566], "end": [30.2584, 79.2187]},
    {"id": "ch-kar-gop", "name": "Chamoli: Karnaprayag - Nandprayag - Gopeshwar", "start": [30.2584, 79.2187], "end": [30.4085, 79.3193]},
    {"id": "ch-gop-pip", "name": "Chamoli: Gopeshwar - Pipalkoti", "start": [30.4085, 79.3193], "end": [30.4368, 79.4293]},
    {"id": "ch-pip-hel", "name": "Chamoli: Pipalkoti - Helang", "start": [30.4368, 79.4293], "end": [30.5090, 79.5140]},
    {"id": "ch-hel-jos", "name": "Chamoli: Helang - Joshimath", "start": [30.5090, 79.5140], "end": [30.5567, 79.5644]},
    {"id": "ch-jos-gov", "name": "Chamoli: Joshimath - Govindghat", "start": [30.5567, 79.5644], "end": [30.6190, 79.5620]},
]


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def interpolate_line(
    lat1: float, lng1: float, lat2: float, lng2: float, steps: int = 10, arc_offset: float = 0.0
) -> list[list[float]]:
    """Build waypoints along a straight line or perpendicular detour arc."""
    dlat, dlng = lat2 - lat1, lng2 - lng1
    norm = math.hypot(dlat, dlng) or 1.0
    plat, plng = -dlng / norm, dlat / norm
    pts: list[list[float]] = []
    for i in range(steps + 1):
        t = i / steps
        bulge = arc_offset * math.sin(math.pi * t)
        pts.append([round(lat1 + dlat * t + plat * bulge, 5), round(lng1 + dlng * t + plng * bulge, 5)])
    return pts


def evaluate_roads(
    sample_dynamic: Callable[[float, float], float | None],
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for seg in ROAD_SEGMENTS:
        pts = interpolate_line(seg["start"][0], seg["start"][1], seg["end"][0], seg["end"][1], steps=8)
        scores = [s for p in pts if (s := sample_dynamic(p[0], p[1])) is not None]
        max_score = max(scores) if scores else 0.0
        mean_score = sum(scores) / len(scores) if scores else 0.0
        if max_score >= 0.8:
            status = "CLOSE"
        elif max_score >= 0.6:
            status = "CAUTION"
        else:
            status = "OPEN"
        results.append(
            {
                "id": seg["id"],
                "name": seg["name"],
                "status": status,
                "max_risk": round(max_score, 3),
                "mean_risk": round(mean_score, 3),
                "high_risk_samples": sum(1 for s in scores if s >= 0.8),
                "coords": pts,
            }
        )
    results.sort(key=lambda x: x["max_risk"], reverse=True)
    return results


def plan_evacuation_route(
    lat: float,
    lng: float,
    sample_dynamic: Callable[[float, float], float | None],
) -> dict[str, Any]:
    """Pick the nearest shelter and choose the candidate detour avoiding high-risk cells."""
    ranked = sorted(
        SHELTERS,
        key=lambda sh: haversine_km(lat, lng, sh["lat"], sh["lng"]),
    )
    shelter = ranked[0]
    best: dict[str, Any] | None = None
    for label, offset in (("direct", 0.0), ("detour_left", 0.025), ("detour_right", -0.025)):
        pts = interpolate_line(lat, lng, shelter["lat"], shelter["lng"], steps=14, arc_offset=offset)
        scores = [s for p in pts if (s := sample_dynamic(p[0], p[1])) is not None]
        high_cells = sum(1 for s in scores if s >= 0.75)
        max_risk = max(scores) if scores else 0.0
        mean_risk = sum(scores) / len(scores) if scores else 0.0
        # Penalize high-risk cells heavily so detours are preferred when direct crosses danger
        cost = high_cells * 5.0 + max_risk * 2.0 + mean_risk + (0.15 if offset != 0.0 else 0.0)
        cand = {
            "strategy": label,
            "cost": round(cost, 3),
            "distance_km": round(haversine_km(lat, lng, shelter["lat"], shelter["lng"]) * (1.18 if offset else 1.0), 2),
            "max_risk": round(max_risk, 3),
            "mean_risk": round(mean_risk, 3),
            "high_risk_cells_crossed": high_cells,
            "coords": pts,
        }
        if best is None or cand["cost"] < best["cost"]:
            best = cand
    assert best is not None
    return {
        "origin": {"lat": round(lat, 5), "lng": round(lng, 5)},
        "shelter": shelter,
        "route": best,
        "avoids_high_risk": best["high_risk_cells_crossed"] == 0,
    }
