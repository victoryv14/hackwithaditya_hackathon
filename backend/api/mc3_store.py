"""SQLite store for LRSS MC-3 (R3 Early Warning & R4 RBAC/Security)."""

from __future__ import annotations

import base64
import json
import os
import re
import sqlite3
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import bcrypt
import jwt

ROOT = Path(__file__).resolve().parents[2]
DB_PATH = ROOT / "database" / "lrss_mc3.db"
UPLOAD_DIR = ROOT / "database" / "uploads"
ENV_PATH = ROOT / "private" / ".env"

VALID_ROLES = {"admin", "officer", "citizen"}
VALID_CHANNELS = {"app", "telegram", "sms_sandbox"}


def load_dotenv(path: Path = ENV_PATH) -> None:
    # Prefer private/.env, fall back to root .env for backwards compatibility
    target = path if path.exists() else (ROOT / ".env")
    if not target.exists():
        return
    for raw in target.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


load_dotenv()

JWT_SECRET = os.environ.get("JWT_SECRET", "")
if not JWT_SECRET:
    raise RuntimeError("JWT_SECRET is missing. Copy .env.example to .env first.")
JWT_TTL_SECONDS = int(os.environ.get("JWT_TTL_SECONDS", "3600"))
RATE_LIMIT_MAX = int(os.environ.get("RATE_LIMIT_MAX_REQUESTS", "30"))
RATE_LIMIT_WINDOW = int(os.environ.get("RATE_LIMIT_WINDOW_SECONDS", "60"))


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def mask_contact(contact: str) -> str:
    c = contact.strip()
    if len(c) <= 4:
        return "****"
    return f"{'*' * (len(c) - 4)}{c[-4:]}"


def send_telegram_alert(text: str) -> dict[str, Any]:
    """Send a live Telegram message if TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set."""
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if not token or not chat_id:
        return {"sent": False, "reason": "telegram_not_configured"}

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = json.dumps({"chat_id": chat_id, "text": text}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return {
                "sent": bool(body.get("ok")),
                "message_id": body.get("result", {}).get("message_id"),
            }
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        return {"sent": False, "reason": str(exc)}


class RateLimiter:
    """Thread-safe sliding-window rate limiter."""

    def __init__(
        self, max_requests: int = RATE_LIMIT_MAX, window_s: int = RATE_LIMIT_WINDOW
    ) -> None:
        self.max_requests = max_requests
        self.window_s = window_s
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_s
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                retry_after = max(1, int(self.window_s - (now - q[0])))
                return False, retry_after
            q.append(now)
            return True, 0


class MC3Store:
    def __init__(self, db_path: Path = DB_PATH) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self.conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self._init_schema()
        self._seed_demo_users()

    def _init_schema(self) -> None:
        with self._lock:
            self.conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL CHECK(role IN ('admin', 'officer', 'citizen')),
                    display_name TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS audit_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL,
                    role TEXT NOT NULL,
                    action TEXT NOT NULL,
                    target TEXT NOT NULL,
                    status TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS subscriptions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    village TEXT NOT NULL,
                    lat REAL NOT NULL,
                    lng REAL NOT NULL,
                    channel TEXT NOT NULL,
                    contact_masked TEXT NOT NULL,
                    contact_hash TEXT NOT NULL,
                    created_by TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS alerts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    village TEXT NOT NULL,
                    lat REAL NOT NULL,
                    lng REAL NOT NULL,
                    risk_level TEXT NOT NULL,
                    rain_mm REAL NOT NULL,
                    duration_h INTEGER NOT NULL,
                    message TEXT NOT NULL,
                    dispatched_by TEXT NOT NULL,
                    recipients_count INTEGER NOT NULL,
                    dispatch_ms INTEGER NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS incidents (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL,
                    lat REAL NOT NULL,
                    lng REAL NOT NULL,
                    photo_filename TEXT,
                    reported_by TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'OPEN',
                    created_at TEXT NOT NULL
                );
                """
            )
            self.conn.commit()

    def _hash_password(self, raw: str) -> str:
        return bcrypt.hashpw(raw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

    def _seed_demo_users(self) -> None:
        demos = [
            ("admin", os.environ.get("ADMIN_DEMO_PASSWORD", ""), "admin", "District Admin (Demo)"),
            ("officer", os.environ.get("OFFICER_DEMO_PASSWORD", ""), "officer", "Chamoli Disaster Officer"),
            ("citizen", os.environ.get("CITIZEN_DEMO_PASSWORD", ""), "citizen", "Resident Subscriber"),
        ]
        with self._lock:
            for username, pwd, role, label in demos:
                if not pwd:
                    continue
                exists = self.conn.execute(
                    "SELECT 1 FROM users WHERE username = ?", (username,)
                ).fetchone()
                if not exists:
                    self.conn.execute(
                        "INSERT INTO users(username, password_hash, role, display_name, created_at) VALUES (?, ?, ?, ?, ?)",
                        (username, self._hash_password(pwd), role, label, utc_now()),
                    )
            self.conn.commit()

    def authenticate(self, username: str, password: str) -> dict[str, Any] | None:
        with self._lock:
            row = self.conn.execute(
                "SELECT username, password_hash, role, display_name FROM users WHERE username = ?",
                (username.strip().lower(),),
            ).fetchone()
        if not row:
            return None
        if not bcrypt.checkpw(password.encode("utf-8"), row["password_hash"].encode("utf-8")):
            return None
        now = int(time.time())
        token = jwt.encode(
            {
                "sub": row["username"],
                "role": row["role"],
                "name": row["display_name"],
                "iat": now,
                "exp": now + JWT_TTL_SECONDS,
            },
            JWT_SECRET,
            algorithm="HS256",
        )
        self.log_audit(row["username"], row["role"], "LOGIN", "auth/login", "OK")
        return {
            "token": token,
            "user": {
                "username": row["username"],
                "role": row["role"],
                "display_name": row["display_name"],
            },
            "expires_in": JWT_TTL_SECONDS,
        }

    def register_citizen(
        self, username: str, password: str, display_name: str = ""
    ) -> dict[str, Any]:
        """Register a new citizen account in SQLite with bcrypt password hashing."""
        clean_user = username.strip().lower()
        if not re.fullmatch(r"[a-z0-9_.-]{3,32}", clean_user):
            raise ValueError("Username must be 3-32 characters (letters, numbers, _, ., -).")
        if len(password) < 6:
            raise ValueError("Password must be at least 6 characters.")
        clean_name = display_name.strip()[:60] or clean_user
        pw_hash = self._hash_password(password)
        try:
            with self._lock:
                self.conn.execute(
                    "INSERT INTO users(username, password_hash, role, display_name, created_at) VALUES (?, ?, 'citizen', ?, ?)",
                    (clean_user, pw_hash, clean_name, utc_now()),
                )
                self.conn.commit()
        except sqlite3.IntegrityError as exc:
            raise ValueError("Username is already registered.") from exc
        self.log_audit(clean_user, "citizen", "REGISTER", "auth/register", "OK")
        auth = self.authenticate(clean_user, password)
        assert auth is not None
        return auth

    def list_users(self) -> list[dict[str, Any]]:
        """List users stored in SQLite (never exposing password hashes)."""
        with self._lock:
            rows = self.conn.execute(
                "SELECT id, username, role, display_name, created_at FROM users ORDER BY id ASC"
            ).fetchall()
        return [dict(r) for r in rows]

    def verify_token(self, auth_header: str | None) -> dict[str, Any] | None:
        if not auth_header or not auth_header.startswith("Bearer "):
            return None
        token = auth_header[7:].strip()
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
            if payload.get("role") not in VALID_ROLES:
                return None
            return payload
        except jwt.PyJWTError:
            return None

    def log_audit(
        self, username: str, role: str, action: str, target: str, status: str
    ) -> None:
        with self._lock:
            self.conn.execute(
                "INSERT INTO audit_log(username, role, action, target, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (username, role, action, target, status, utc_now()),
            )
            self.conn.commit()

    def list_audit_logs(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            rows = self.conn.execute(
                "SELECT id, username, role, action, target, status, created_at FROM audit_log ORDER BY id DESC LIMIT ?",
                (max(1, min(limit, 500)),),
            ).fetchall()
        return [dict(r) for r in rows]

    def add_subscription(
        self, village: str, lat: float, lng: float, channel: str, contact: str, username: str
    ) -> dict[str, Any]:
        if channel not in VALID_CHANNELS:
            raise ValueError(f"channel must be one of {sorted(VALID_CHANNELS)}")
        clean_village = re.sub(r"[^a-zA-Z0-9\s\-_.]", "", village).strip()[:80]
        if not clean_village:
            raise ValueError("village name is required")
        if not contact.strip():
            raise ValueError("contact is required")
        masked = mask_contact(contact)
        contact_hash = self._hash_password(contact.strip())
        with self._lock:
            cur = self.conn.execute(
                """INSERT INTO subscriptions(village, lat, lng, channel, contact_masked, contact_hash, created_by, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (clean_village, lat, lng, channel, masked, contact_hash, username, utc_now()),
            )
            self.conn.commit()
            sub_id = cur.lastrowid
        return {
            "id": sub_id,
            "village": clean_village,
            "lat": lat,
            "lng": lng,
            "channel": channel,
            "contact_masked": masked,
            "created_by": username,
        }

    def list_subscriptions(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self.conn.execute(
                "SELECT id, village, lat, lng, channel, contact_masked, created_by, created_at FROM subscriptions ORDER BY id DESC"
            ).fetchall()
        return [dict(r) for r in rows]

    def dispatch_alert(
        self,
        village: str,
        lat: float,
        lng: float,
        risk_level: str,
        rain_mm: float,
        duration_h: int,
        message: str,
        username: str,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        with self._lock:
            cnt = self.conn.execute(
                "SELECT COUNT(*) FROM subscriptions WHERE LOWER(village) = LOWER(?)",
                (village.strip(),),
            ).fetchone()[0]
        alert_text = (
            f"LRSS LANDSLIDE ALERT [{risk_level}]\n"
            f"Village: {village.strip()}\n"
            f"Rainfall: {rain_mm:.0f} mm / {duration_h}h\n"
            f"Action: {message.strip()[:300]}"
        )
        tg_result = send_telegram_alert(alert_text)
        dispatch_ms = int((time.perf_counter() - t0) * 1000)
        with self._lock:
            cur = self.conn.execute(
                """INSERT INTO alerts(village, lat, lng, risk_level, rain_mm, duration_h, message, dispatched_by, recipients_count, dispatch_ms, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    village.strip()[:80],
                    lat,
                    lng,
                    risk_level,
                    rain_mm,
                    duration_h,
                    message.strip()[:300],
                    username,
                    int(cnt),
                    dispatch_ms,
                    utc_now(),
                ),
            )
            self.conn.commit()
            alert_id = cur.lastrowid
        return {
            "id": alert_id,
            "village": village.strip()[:80],
            "risk_level": risk_level,
            "rain_mm": rain_mm,
            "duration_h": duration_h,
            "recipients_count": int(cnt),
            "dispatch_ms": dispatch_ms,
            "sla_met_under_2min": dispatch_ms < 120_000,
            "telegram": tg_result,
        }

    def list_alerts(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            rows = self.conn.execute(
                "SELECT * FROM alerts ORDER BY id DESC LIMIT ?",
                (max(1, min(limit, 200)),),
            ).fetchall()
        return [dict(r) for r in rows]

    def create_incident(
        self,
        title: str,
        description: str,
        lat: float,
        lng: float,
        username: str,
        photo_base64: str | None = None,
    ) -> dict[str, Any]:
        clean_title = title.strip()[:100]
        if not clean_title:
            raise ValueError("title is required")
        photo_filename = None
        if photo_base64:
            raw_b64 = photo_base64.split(",", 1)[1] if "," in photo_base64 else photo_base64
            data = base64.b64decode(raw_b64, validate=True)
            if len(data) > 2 * 1024 * 1024:
                raise ValueError("photo must be <= 2 MB")
            photo_filename = f"{uuid.uuid4().hex}.jpg"
            (UPLOAD_DIR / photo_filename).write_bytes(data)
        with self._lock:
            cur = self.conn.execute(
                """INSERT INTO incidents(title, description, lat, lng, photo_filename, reported_by, status, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?)""",
                (clean_title, description.strip()[:500], lat, lng, photo_filename, username, utc_now()),
            )
            self.conn.commit()
            inc_id = cur.lastrowid
        return {
            "id": inc_id,
            "title": clean_title,
            "lat": lat,
            "lng": lng,
            "has_photo": photo_filename is not None,
            "status": "OPEN",
        }

    def list_incidents(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            rows = self.conn.execute(
                "SELECT id, title, description, lat, lng, photo_filename, reported_by, status, created_at FROM incidents ORDER BY id DESC LIMIT ?",
                (max(1, min(limit, 200)),),
            ).fetchall()
        return [dict(r) for r in rows]
