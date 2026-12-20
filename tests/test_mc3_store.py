"""Unit tests for scripts/api/mc3_store.py."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

API_DIR = Path(__file__).resolve().parents[1] / "backend" / "api"
sys.path.insert(0, str(API_DIR))

os.environ.setdefault("JWT_SECRET", "test-secret-key-for-pytest-only-123456")
os.environ.setdefault("ADMIN_DEMO_PASSWORD", "Admin@Test123")
os.environ.setdefault("OFFICER_DEMO_PASSWORD", "Officer@Test123")
os.environ.setdefault("CITIZEN_DEMO_PASSWORD", "Citizen@Test123")

import mc3_store  # noqa: E402
from mc3_store import MC3Store, RateLimiter, mask_contact  # noqa: E402


@pytest.fixture()
def store(tmp_path: Path):
    s = MC3Store(db_path=tmp_path / "lrss_test.db")
    yield s
    s.conn.close()


def test_mask_contact() -> None:
    assert mask_contact("9876543210") == "******3210"
    assert mask_contact("1234") == "****"
    assert mask_contact("ab") == "****"


def test_rate_limiter_allows_then_blocks() -> None:
    limiter = RateLimiter(max_requests=2, window_s=60)
    assert limiter.allow("ip:1")[0] is True
    assert limiter.allow("ip:1")[0] is True
    allowed, retry = limiter.allow("ip:1")
    assert allowed is False
    assert retry >= 1


def test_auth_and_jwt_verification(store: MC3Store) -> None:
    res = store.authenticate("officer", "Officer@Test123")
    assert res is not None
    assert res["user"]["role"] == "officer"
    payload = store.verify_token(f"Bearer {res['token']}")
    assert payload is not None
    assert payload["sub"] == "officer"

    assert store.authenticate("officer", "wrong-password") is None
    assert store.verify_token("Bearer invalid.token.here") is None
    assert store.verify_token(None) is None


def test_register_citizen_and_list_users(store: MC3Store) -> None:
    res = store.register_citizen("alice", "Secret123", "Alice Resident")
    assert res["user"]["role"] == "citizen"
    assert res["user"]["username"] == "alice"

    with pytest.raises(ValueError, match="already registered"):
        store.register_citizen("alice", "Secret123", "Alice Dup")

    with pytest.raises(ValueError, match="at least 6"):
        store.register_citizen("bob", "123", "Bob")

    users = store.list_users()
    assert any(u["username"] == "alice" for u in users)
    assert all("password_hash" not in u for u in users)


def test_subscription_alert_incident_and_audit(store: MC3Store) -> None:
    sub = store.add_subscription("Joshimath", 30.55, 79.56, "telegram", "9876543210", "citizen")
    assert sub["contact_masked"] == "******3210"
    assert len(store.list_subscriptions()) == 1

    with pytest.raises(ValueError):
        store.add_subscription("Joshimath", 30.55, 79.56, "pigeon", "9876543210", "citizen")

    with patch.object(mc3_store, "send_telegram_alert", return_value={"sent": True, "message_id": 99}):
        alert = store.dispatch_alert(
            "Joshimath", 30.55, 79.56, "HIGH", 120.0, 48, "Evacuate safely.", "officer"
        )
    assert alert["recipients_count"] == 1
    assert alert["sla_met_under_2min"] is True
    assert alert["telegram"]["sent"] is True
    assert len(store.list_alerts()) == 1

    inc = store.create_incident("Rockfall", "Blocked road", 30.5, 79.5, "officer")
    assert inc["status"] == "OPEN"
    assert len(store.list_incidents()) == 1

    store.log_audit("admin", "admin", "TEST", "unit", "OK")
    logs = store.list_audit_logs()
    assert len(logs) >= 1
