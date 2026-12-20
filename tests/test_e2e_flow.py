"""End-to-end integration test: login -> susceptibility -> 403 RBAC -> auto-dispatch -> evacuation route."""

from __future__ import annotations

import json
import os
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path

import pytest

API_DIR = Path(__file__).resolve().parents[1] / "backend" / "api"
sys.path.insert(0, str(API_DIR))
os.environ.setdefault("JWT_SECRET", "test-secret-key-for-pytest-only-123456")
os.environ.setdefault("ADMIN_DEMO_PASSWORD", "Admin@Test123")
os.environ.setdefault("OFFICER_DEMO_PASSWORD", "Officer@Test123")
os.environ.setdefault("CITIZEN_DEMO_PASSWORD", "Citizen@Test123")

import susceptibility_api as api  # noqa: E402
from mc3_store import MC3Store, RateLimiter  # noqa: E402


def _req(base: str, path: str, method: str = "GET", body: dict | None = None, token: str | None = None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(f"{base}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8"))


@pytest.mark.skipif(not api.SUSCEPTIBILITY_PATH.exists(), reason="Chamoli raster missing")
def test_e2e_login_query_rbac_dispatch_and_route(tmp_path: Path) -> None:
    api.STORE = api.RasterStore()
    api.MC3 = MC3Store(db_path=tmp_path / "e2e.db")
    api.LIMITER = RateLimiter(max_requests=200, window_s=60)

    server = api.ReusableThreadingHTTPServer(("127.0.0.1", 0), api.Handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{port}"

    try:
        # 1. Health check
        code, health = _req(base, "/health")
        assert code == 200 and health["status"] == "ok"

        # 2. Susceptibility query with rainfall trigger
        code, susc = _req(base, "/api/susceptibility?lat=30.55&lng=79.56&duration_h=48&rain_mm=120")
        assert code == 200
        assert susc["status"] == "valid"
        assert "rainfall_trigger" in susc

        # 3. Citizen login + subscribe + 403 RBAC check on alert dispatch
        code, cit = _req(base, "/api/auth/login", "POST", {"username": "citizen", "password": os.environ["CITIZEN_DEMO_PASSWORD"]})
        assert code == 200
        cit_token = cit["token"]

        code, sub = _req(
            base,
            "/api/subscriptions",
            "POST",
            {"village": "Joshimath", "lat": 30.55, "lng": 79.56, "channel": "app", "contact": "9876543210"},
            token=cit_token,
        )
        assert code == 201 and sub["contact_masked"] == "******3210"

        code, denied = _req(
            base,
            "/api/alerts/dispatch",
            "POST",
            {"rain_mm": 120, "duration_h": 48, "message": "Test"},
            token=cit_token,
        )
        assert code == 403 and "error" in denied

        # 4. Officer login + auto-dispatch by location + 403 on audit logs
        code, off = _req(base, "/api/auth/login", "POST", {"username": "officer", "password": os.environ["OFFICER_DEMO_PASSWORD"]})
        assert code == 200
        off_token = off["token"]

        code, audit_denied = _req(base, "/api/audit-logs", token=off_token)
        assert code == 403 and "error" in audit_denied

        code, dispatch = _req(
            base,
            "/api/alerts/dispatch",
            "POST",
            {"rain_mm": 180, "duration_h": 24, "message": "Move to shelter"},
            token=off_token,
        )
        assert code in (200, 201)
        assert dispatch["evaluated_subscriptions"] == 1

        # 5. Evacuation route
        code, route = _req(base, "/api/evacuation/route?lat=30.48&lng=79.48&duration_h=48&rain_mm=120")
        assert code == 200
        assert "shelter" in route and "route" in route
    finally:
        server.shutdown()
        server.server_close()
