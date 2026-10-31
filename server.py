#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""CET Word Lab local server: static site + accounts + admin APIs.

Run:
    python server.py
Then open http://127.0.0.1:8000

The first start creates an administrator account:
    username: admin
    password: Admin@CET2026  (override with CET_ADMIN_PASSWORD)

Passwords are stored as PBKDF2 hashes. The administrator can reset a password
and receive a one-time temporary password, but cannot read the original one.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import socket
import sqlite3
import string
import threading
import time
import webbrowser
from http import cookies
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "cet_word_lab.db"
COOKIE_NAME = "cet_session"
SESSION_DAYS = 7
PBKDF2_ITERATIONS = 260_000
MAX_BODY = 1_500_000

ADMIN_USERNAME = os.environ.get("CET_ADMIN_USER", "admin")
ADMIN_PASSWORD = os.environ.get("CET_ADMIN_PASSWORD", "Admin@CET2026")

TIERS = [
    {"id": "bronze", "name": "青铜", "min": 0, "max": 199},
    {"id": "silver", "name": "白银", "min": 200, "max": 499},
    {"id": "gold", "name": "黄金", "min": 500, "max": 999},
    {"id": "platinum", "name": "铂金", "min": 1000, "max": 1199},
    {"id": "diamond", "name": "钻石", "min": 1200, "max": 1499},
    {"id": "star", "name": "星耀", "min": 1500, "max": 1999},
    {"id": "king", "name": "王者", "min": 2000, "max": None},
]

USERNAME_RE = re.compile(r"^[A-Za-z0-9]{3,24}$")
LOGIN_WINDOW = 600
LOGIN_MAX_FAILS = 6
LOGIN_BLOCK = 300
_login_failures: dict[tuple[str, str], list[float]] = {}
_login_lock = threading.Lock()


def now() -> int:
    return int(time.time())


def tier_for(points: int) -> dict:
    for tier in reversed(TIERS):
        if points >= tier["min"]:
            return tier
    return TIERS[0]


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt_hex, digest_hex = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations)
        )
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def temp_password() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
    return "CET-" + "".join(secrets.choice(alphabet) for _ in range(8))


def db_connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=8)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db() -> None:
    conn = db_connect()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE COLLATE NOCASE,
            display_name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            avatar TEXT,
            role TEXT NOT NULL DEFAULT 'user',
            points INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL,
            last_login INTEGER,
            last_active INTEGER,
            status TEXT NOT NULL DEFAULT 'active'
        );
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS states (
            user_id INTEGER PRIMARY KEY,
            state_json TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            kind TEXT NOT NULL,
            question TEXT,
            selected TEXT,
            answer TEXT,
            correct INTEGER NOT NULL DEFAULT 0,
            detail TEXT,
            created_at INTEGER NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
        """
    )
    columns = [row[1] for row in conn.execute("PRAGMA table_info(users)").fetchall()]
    if "avatar" not in columns:
        conn.execute("ALTER TABLE users ADD COLUMN avatar TEXT")
    admin = conn.execute("SELECT id FROM users WHERE username = ?", (ADMIN_USERNAME,)).fetchone()
    if admin is None:
        conn.execute(
            "INSERT INTO users (username, display_name, password_hash, role, points, created_at) "
            "VALUES (?, ?, ?, 'admin', 0, ?)",
            (ADMIN_USERNAME, "系统管理员", hash_password(ADMIN_PASSWORD), now()),
        )
        conn.commit()
        print(f"[init] 管理员账号已创建：{ADMIN_USERNAME} / {ADMIN_PASSWORD}")
    conn.close()


def user_public(row: sqlite3.Row, points: int | None = None) -> dict:
    return {
        "id": row["id"],
        "username": row["username"],
        "display_name": row["display_name"],
        "role": row["role"],
        "points": int(row["points"] if points is None else points),
        "avatar_url": f"/api/avatar/{row['id']}" if row["avatar"] else None,
    }


def parse_cookie(header: str | None) -> dict[str, str]:
    jar = cookies.SimpleCookie()
    if header:
        try:
            jar.load(header)
        except cookies.CookieError:
            return {}
    return {key: morsel.value for key, morsel in jar.items()}


class Handler(SimpleHTTPRequestHandler):
    server_version = "CETWordLab/2.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    # ---------- helpers ----------
    def json_body(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None
        if length <= 0 or length > MAX_BODY:
            return None
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    def send_json(self, status: int, payload: dict, extra_headers: dict | None = None) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if extra_headers:
            for key, value in extra_headers.items():
                self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def redirect(self, location: str) -> None:
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def current_user(self, conn: sqlite3.Connection) -> sqlite3.Row | None:
        token = parse_cookie(self.headers.get("Cookie")).get(COOKIE_NAME)
        if not token:
            return None
        row = conn.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id "
            "WHERE s.token = ? AND s.expires_at > ? AND u.status = 'active'",
            (token, now()),
        ).fetchone()
        return row

    def require_user(self, conn: sqlite3.Connection):
        user = self.current_user(conn)
        if user is None:
            self.send_json(401, {"error": "请先登录"})
            return None
        return user

    def require_admin(self, conn: sqlite3.Connection):
        user = self.require_user(conn)
        if user is None:
            return None
        if user["role"] != "admin":
            self.send_json(403, {"error": "需要管理员权限"})
            return None
        return user

    def client_ip(self) -> str:
        return self.client_address[0] if self.client_address else "local"

    def login_blocked(self, ip: str, username: str) -> bool:
        key = (ip, username.lower())
        with _login_lock:
            attempts = [t for t in _login_failures.get(key, []) if now() - t < LOGIN_WINDOW]
            _login_failures[key] = attempts
            if len(attempts) >= LOGIN_MAX_FAILS and now() - attempts[-1] < LOGIN_BLOCK:
                return True
        return False

    def note_login_failure(self, ip: str, username: str) -> None:
        key = (ip, username.lower())
        with _login_lock:
            _login_failures.setdefault(key, []).append(now())

    def clear_login_failures(self, ip: str, username: str) -> None:
        with _login_lock:
            _login_failures.pop((ip, username.lower()), None)

    def issue_session(self, conn: sqlite3.Connection, user_id: int) -> str:
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (token, user_id, now(), now() + SESSION_DAYS * 86400),
        )
        conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now(),))
        return token

    def session_cookie(self, token: str) -> str:
        parts = [
            f"{COOKIE_NAME}={token}",
            "Path=/",
            "HttpOnly",
            "SameSite=Lax",
            f"Max-Age={SESSION_DAYS * 86400}",
        ]
        if self.headers.get("X-Forwarded-Proto") == "https":
            parts.append("Secure")
        return "; ".join(parts)

    # ---------- dispatch ----------
    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/"):
            self.handle_api_get(parsed)
            return
        if (
            parsed.path in ("/server.py", "/cet_word_lab.db")
            or parsed.path.endswith((".db", ".sqlite", ".sqlite3", ".py", ".pyc", ".log"))
            or parsed.path.startswith("/.")
        ):
            self.send_error(404)
            return
        if parsed.path in ("/", "/index.html"):
            conn = db_connect()
            user = self.current_user(conn)
            conn.close()
            if user is None:
                self.redirect("/login.html")
                return
            if user["role"] == "admin":
                self.redirect("/admin.html")
                return
            if parsed.path == "/":
                self.path = "/index.html"
        if parsed.path == "/admin.html":
            conn = db_connect()
            user = self.current_user(conn)
            conn.close()
            if user is None:
                self.redirect("/login.html")
                return
            if user["role"] != "admin":
                self.redirect("/index.html")
                return
        if parsed.path == "/login.html":
            conn = db_connect()
            user = self.current_user(conn)
            conn.close()
            if user is not None:
                self.redirect("/admin.html" if user["role"] == "admin" else "/index.html")
                return
        super().do_GET()

    def do_POST(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            self.send_json(404, {"error": "Not found"})
            return
        self.handle_api_post(parsed)

    # ---------- auth APIs ----------
    def handle_api_get(self, parsed) -> None:
        conn = db_connect()
        try:
            path = parsed.path
            match_avatar = re.fullmatch(r"/api/avatar/(\d+)", path)
            if match_avatar:
                target = conn.execute("SELECT avatar FROM users WHERE id = ?", (int(match_avatar.group(1)),)).fetchone()
                if target is None or not target["avatar"]:
                    self.send_json(404, {"error": "头像不存在"})
                    return
                header, encoded = target["avatar"].split(",", 1)
                mime = header.split(";")[0].replace("data:", "")
                raw = base64.b64decode(encoded)
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "no-cache")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(raw)
                return
            if path == "/api/me":
                user = self.require_user(conn)
                if user is None:
                    return
                self.send_json(200, {"user": user_public(user)})
                return
            if path == "/api/state":
                user = self.require_user(conn)
                if user is None:
                    return
                row = conn.execute("SELECT state_json FROM states WHERE user_id = ?", (user["id"],)).fetchone()
                state = None
                if row:
                    try:
                        state = json.loads(row["state_json"])
                    except json.JSONDecodeError:
                        state = None
                self.send_json(200, {"state": state, "points": user["points"]})
                return
            if path == "/api/admin/overview":
                admin = self.require_admin(conn)
                if admin is None:
                    return
                today_start = int(time.mktime(time.localtime()[:3] + (0, 0, 0, 0, 0, -1)))
                users = conn.execute("SELECT COUNT(*) AS c FROM users WHERE role = 'user'").fetchone()["c"]
                active_today = conn.execute(
                    "SELECT COUNT(DISTINCT user_id) AS c FROM events WHERE created_at >= ?", (today_start,)
                ).fetchone()["c"]
                points = conn.execute("SELECT COALESCE(SUM(points), 0) AS c FROM users WHERE role = 'user'").fetchone()["c"]
                events = conn.execute("SELECT COUNT(*) AS c FROM events").fetchone()["c"]
                correct = conn.execute("SELECT COALESCE(SUM(correct), 0) AS c FROM events").fetchone()["c"]
                self.send_json(
                    200,
                    {
                        "users": users,
                        "active_today": active_today,
                        "total_points": points,
                        "events": events,
                        "accuracy": round((correct / events) * 100, 1) if events else 0,
                    },
                )
                return
            if path == "/api/admin/users":
                admin = self.require_admin(conn)
                if admin is None:
                    return
                query = parse_qs(parsed.query).get("search", [""])[0].strip()
                params = []
                where = "WHERE u.role = 'user'"
                if query:
                    where += " AND (u.username LIKE ? OR u.display_name LIKE ?)"
                    params += [f"%{query}%", f"%{query}%"]
                rows = conn.execute(
                    f"""
                    SELECT u.*,
                           COUNT(e.id) AS answer_count,
                           COALESCE(SUM(e.correct), 0) AS correct_count,
                           MAX(e.created_at) AS last_answer
                    FROM users u LEFT JOIN events e ON e.user_id = u.id
                    {where}
                    GROUP BY u.id
                    ORDER BY u.points DESC, u.id ASC
                   """,
                    params,
                ).fetchall()
                users = []
                for row in rows:
                    tier = tier_for(row["points"])
                    answers = row["answer_count"] or 0
                    correct = row["correct_count"] or 0
                    users.append(
                        {
                            "id": row["id"],
                            "username": row["username"],
                            "display_name": row["display_name"],
                            "points": row["points"],
                            "tier": tier,
                            "created_at": row["created_at"],
                            "last_login": row["last_login"],
                            "last_active": row["last_active"],
                            "last_answer": row["last_answer"],
                            "answer_count": answers,
                            "correct_count": correct,
                            "accuracy": round(correct / answers * 100, 1) if answers else 0,
                            "has_password": bool(row["password_hash"]),
                            "avatar_url": f"/api/avatar/{row['id']}" if row["avatar"] else None,
                        }
                    )
                self.send_json(200, {"users": users})
                return
            if path == "/api/admin/events":
                admin = self.require_admin(conn)
                if admin is None:
                    return
                limit = min(200, max(1, int(parse_qs(parsed.query).get("limit", ["80"])[0] or 80)))
                rows = conn.execute(
                    "SELECT e.id, e.kind, e.question, e.selected, e.answer, e.correct, e.detail, e.created_at, "
                    "u.username, u.display_name FROM events e JOIN users u ON u.id = e.user_id "
                    "ORDER BY e.created_at DESC LIMIT ?",
                    (limit,),
                ).fetchall()
                self.send_json(200, {"events": [dict(row) for row in rows]})
                return
            match = re.fullmatch(r"/api/admin/users/(\d+)", path)
            if match:
                admin = self.require_admin(conn)
                if admin is None:
                    return
                user_id = int(match.group(1))
                row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
                if row is None:
                    self.send_json(404, {"error": "用户不存在"})
                    return
                state_row = conn.execute("SELECT state_json FROM states WHERE user_id = ?", (user_id,)).fetchone()
                state = None
                if state_row:
                    try:
                        state = json.loads(state_row["state_json"])
                    except json.JSONDecodeError:
                        state = None
                events = conn.execute(
                    "SELECT id, kind, question, selected, answer, correct, detail, created_at "
                    "FROM events WHERE user_id = ? ORDER BY created_at DESC LIMIT 120",
                    (user_id,),
                ).fetchall()
                self.send_json(
                    200,
                    {
                        "user": {
                            "id": row["id"],
                            "username": row["username"],
                            "display_name": row["display_name"],
                            "role": row["role"],
                            "points": row["points"],
                            "tier": tier_for(row["points"]),
                            "created_at": row["created_at"],
                            "last_login": row["last_login"],
                            "last_active": row["last_active"],
                            "avatar_url": f"/api/avatar/{row['id']}" if row["avatar"] else None,
                            "password_algo": row["password_hash"].split("$")[0],
                            "password_note": "密码使用不可逆哈希保存，管理员无法查看明文，只能重置。",
                        },
                        "state": state,
                        "events": [dict(event) for event in events],
                    },
                )
                return
            self.send_json(404, {"error": "Not found"})
        except Exception as error:
            print("[api-get]", repr(error))
            self.send_json(500, {"error": "服务器错误"})
        finally:
            conn.close()

    def handle_api_post(self, parsed) -> None:
        path = parsed.path
        payload = self.json_body()
        if payload is None:
            self.send_json(400, {"error": "请求格式错误"})
            return
        conn = db_connect()
        try:
            if path == "/api/register":
                self.api_register(conn, payload)
                return
            if path == "/api/login":
                self.api_login(conn, payload)
                return
            if path == "/api/logout":
                token = parse_cookie(self.headers.get("Cookie")).get(COOKIE_NAME)
                if token:
                    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                    conn.commit()
                self.send_json(200, {"ok": True}, {"Set-Cookie": f"{COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"})
                return
            user = self.current_user(conn)
            if user is None:
                self.send_json(401, {"error": "请先登录"})
                return
            if path == "/api/avatar":
                avatar = str(payload.get("avatar", ""))
                match_data = re.fullmatch(r"data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)", avatar)
                if not match_data:
                    self.send_json(400, {"error": "仅支持 JPG / PNG / WEBP 图片"})
                    return
                if len(avatar) > 1_200_000:
                    self.send_json(400, {"error": "图片太大，请选择 2MB 以内的图片"})
                    return
                try:
                    raw = base64.b64decode(match_data.group(2), validate=True)
                except (ValueError, TypeError):
                    self.send_json(400, {"error": "图片数据无效"})
                    return
                if len(raw) > 800_000:
                    self.send_json(400, {"error": "图片太大，请压缩后重试"})
                    return
                mime = match_data.group(1)
                magic_ok = (
                    (mime == "jpeg" and raw.startswith(b"\xff\xd8\xff")) or
                    (mime == "png" and raw.startswith(b"\x89PNG\r\n\x1a\n")) or
                    (mime == "webp" and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")
                )
                if not magic_ok:
                    self.send_json(400, {"error": "图片格式与内容不匹配"})
                    return
                conn.execute("UPDATE users SET avatar = ? WHERE id = ?", (avatar, user["id"]))
                conn.commit()
                self.send_json(200, {"ok": True, "avatar_url": f"/api/avatar/{user['id']}"})
                return
            if path == "/api/change-password":
                current_password = str(payload.get("current_password", ""))
                new_password = str(payload.get("new_password", ""))
                if not verify_password(current_password, user["password_hash"]):
                    self.send_json(400, {"error": "当前密码不正确"})
                    return
                if len(new_password) < 8 or len(new_password) > 128:
                    self.send_json(400, {"error": "新密码至少 8 位"})
                    return
                conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(new_password), user["id"]))
                conn.commit()
                self.send_json(200, {"ok": True})
                return
            if path == "/api/state":
                state = payload.get("state")
                if not isinstance(state, dict):
                    self.send_json(400, {"error": "state 格式错误"})
                    return
                points = state.get("points", 0)
                try:
                    points = max(-10_000_000, min(10_000_000, int(points)))
                except (TypeError, ValueError):
                    points = user["points"]
                raw = json.dumps(state, ensure_ascii=False)[:MAX_BODY]
                conn.execute(
                    "INSERT INTO states (user_id, state_json, updated_at) VALUES (?, ?, ?) "
                    "ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at",
                    (user["id"], raw, now()),
                )
                conn.execute(
                    "UPDATE users SET points = ?, last_active = ? WHERE id = ?",
                    (points, now(), user["id"]),
                )
                conn.commit()
                self.send_json(200, {"ok": True, "points": points})
                return
            if path == "/api/events":
                kind = str(payload.get("kind", "answer"))[:30]
                question = str(payload.get("question", ""))[:500]
                selected = str(payload.get("selected", ""))[:300]
                answer = str(payload.get("answer", ""))[:300]
                correct = 1 if payload.get("correct") else 0
                detail = str(payload.get("detail", ""))[:2000]
                conn.execute(
                    "INSERT INTO events (user_id, kind, question, selected, answer, correct, detail, created_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (user["id"], kind, question, selected, answer, correct, detail, now()),
                )
                conn.execute("UPDATE users SET last_active = ? WHERE id = ?", (now(), user["id"]))
                conn.commit()
                self.send_json(200, {"ok": True})
                return
            match = re.fullmatch(r"/api/admin/users/(\d+)/reset-password", path)
            if match:
                if user["role"] != "admin":
                    self.send_json(403, {"error": "需要管理员权限"})
                    return
                target = conn.execute("SELECT * FROM users WHERE id = ?", (int(match.group(1)),)).fetchone()
                if target is None:
                    self.send_json(404, {"error": "用户不存在"})
                    return
                password = temp_password()
                conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(password), target["id"]))
                conn.execute("DELETE FROM sessions WHERE user_id = ?", (target["id"],))
                conn.commit()
                self.send_json(
                    200,
                    {
                        "ok": True,
                        "username": target["username"],
                        "temporary_password": password,
                        "note": "临时密码只显示这一次。请让用户登录后立即修改密码。",
                    },
                )
                return
            self.send_json(404, {"error": "Not found"})
        except Exception as error:
            print("[api-post]", repr(error))
            self.send_json(500, {"error": "服务器错误"})
        finally:
            conn.close()

    def api_register(self, conn: sqlite3.Connection, payload: dict) -> None:
        username = str(payload.get("username", "")).strip()
        display_name = str(payload.get("display_name", "")).strip() or username
        password = str(payload.get("password", ""))
        if not USERNAME_RE.fullmatch(username):
            self.send_json(400, {"error": "用户名需为 3–24 位字母或数字。"})
            return
        if len(password) < 8 or len(password) > 128:
            self.send_json(400, {"error": "密码至少 8 位，最多 128 位"})
            return
        if len(display_name) > 30:
            display_name = display_name[:30]
        exists = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if exists:
            self.send_json(409, {"error": "用户名已被占用"})
            return
        try:
            cur = conn.execute(
                "INSERT INTO users (username, display_name, password_hash, role, points, created_at) "
                "VALUES (?, ?, ?, 'user', 0, ?)",
                (username, display_name, hash_password(password), now()),
            )
            user_id = cur.lastrowid
            token = self.issue_session(conn, user_id)
            conn.execute("UPDATE users SET last_login = ? WHERE id = ?", (now(), user_id))
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            self.send_json(
                200,
                {"user": user_public(row), "ok": True},
                {"Set-Cookie": self.session_cookie(token)},
            )
        except sqlite3.IntegrityError:
            self.send_json(409, {"error": "用户名已被占用"})

    def api_login(self, conn: sqlite3.Connection, payload: dict) -> None:
        username = str(payload.get("username", "")).strip()
        password = str(payload.get("password", ""))
        ip = self.client_ip()
        if self.login_blocked(ip, username):
            self.send_json(429, {"error": "登录失败次数过多，请 5 分钟后再试"})
            return
        row = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        if row is None or not verify_password(password, row["password_hash"]):
            self.note_login_failure(ip, username)
            self.send_json(401, {"error": "用户名或密码错误"})
            return
        if row["status"] != "active":
            self.send_json(403, {"error": "账号已被停用"})
            return
        self.clear_login_failures(ip, username)
        token = self.issue_session(conn, row["id"])
        conn.execute("UPDATE users SET last_login = ?, last_active = ? WHERE id = ?", (now(), now(), row["id"]))
        conn.commit()
        self.send_json(
            200,
            {"user": user_public(row), "ok": True},
            {"Set-Cookie": self.session_cookie(token)},
        )

    def list_directory(self, path):
        self.send_error(404)
        return None

    def log_message(self, fmt: str, *args) -> None:
        # Keep the console readable; errors still surface through API responses.
        if self.path.startswith("/api/"):
            return
        super().log_message(fmt, *args)


def main() -> int:
    parser = argparse.ArgumentParser(description="CET Word Lab server")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="0.0.0.0", help="0.0.0.0 lets other devices on the LAN connect")
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    init_db()
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    local_url = f"http://127.0.0.1:{args.port}/"
    print(f"CET Word Lab running at {local_url}")
    if args.host in ("0.0.0.0", ""):
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.connect(("8.8.8.8", 80))
            lan_ip = sock.getsockname()[0]
            sock.close()
            print(f"LAN access: http://{lan_ip}:{args.port}/")
        except OSError:
            pass
        print("开放局域网访问：请让同一 Wi-Fi 下的设备访问上面的 LAN 地址；如被拦截，请在 Windows 防火墙中允许 Python。")
    print(f"Database: {DB_PATH}")
    print(f"Admin: {ADMIN_USERNAME} / {ADMIN_PASSWORD}")
    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(local_url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
