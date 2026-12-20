"""Performance benchmark verifying LRSS map/API queries complete well under 1 minute."""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path

API_DIR = Path(__file__).resolve().parent / "api"
sys.path.insert(0, str(API_DIR))
os.environ.setdefault("JWT_SECRET", "bench-secret-key")

import susceptibility_api as api  # noqa: E402
from routing_data import evaluate_roads, plan_evacuation_route  # noqa: E402


def main() -> None:
    t0 = time.perf_counter()
    store = api.RasterStore()
    load_s = time.perf_counter() - t0

    t1 = time.perf_counter()
    susc = store.query(30.55, 79.56)
    query_ms = (time.perf_counter() - t1) * 1000

    def sampler(lat: float, lng: float) -> float | None:
        res = store.query(lat, lng)
        if res.get("status") != "valid" or res.get("score") is None:
            return None
        trig = api.compute_rainfall_trigger(
            float(res["score"]), 120.0, 120.0, 120.0, store.thresholds_mm, duration_h=48, rain_mm=120.0
        )
        return float(trig["dynamic_score"])

    t2 = time.perf_counter()
    roads = evaluate_roads(sampler)
    roads_ms = (time.perf_counter() - t2) * 1000

    t3 = time.perf_counter()
    plan = plan_evacuation_route(30.48, 79.48, sampler)
    evac_ms = (time.perf_counter() - t3) * 1000

    total_s = load_s + (query_ms + roads_ms + evac_ms) / 1000.0
    print(f"Raster+model load:     {load_s:.2f} s")
    print(f"Single pixel query:    {query_ms:.1f} ms (tier={susc.get('tier')})")
    print(f"Road risk ({len(roads)} segs):   {roads_ms:.1f} ms")
    print(f"Evacuation route:      {evac_ms:.1f} ms (shelter={plan['shelter']['id']})")
    print(f"TOTAL end-to-end:      {total_s:.2f} s (SLA < 60.0 s: {'PASS' if total_s < 60 else 'FAIL'})")
    if total_s >= 60.0:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
