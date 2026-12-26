"""
Mad Album sign-in sessions.

A session is a signed JWT in an HttpOnly cookie. It carries the user id,
role, studio id and the user's session_version; every request re-checks the
user row, so pausing a studio, deactivating a login or changing a password
takes effect immediately.
"""

import re
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt

from app.config import get_settings

COOKIE_NAME = "ma_session"
SESSION_HOURS = 12
JWT_ALGORITHM = "HS256"
_AUDIENCE = "mad-album-session"

SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$")
# Paths the app itself uses at the top level; a studio can never take these.
RESERVED_SLUGS = {
    "admin", "api", "assets", "e", "gallery", "health", "login", "logout", "platform",
    "register", "storage", "docs", "redoc", "openapi.json", "static", "madtech", "mad-album",
    "madalbum", "help", "support", "pricing", "about", "terms", "privacy", "signup", "www",
    "face-data", "refunds", "cookies", "grievance", "guides", "landing",
}


@dataclass(frozen=True)
class Session:
    user_id: int
    role: str  # "studio" | "owner"
    studio_id: Optional[int]
    version: int


def make_session_token(user_id: int, role: str, studio_id: Optional[int], version: int) -> str:
    payload = {
        "sub": str(user_id),
        "role": role,
        "sid": studio_id,
        "v": version,
        "aud": _AUDIENCE,
        "exp": datetime.now(timezone.utc) + timedelta(hours=SESSION_HOURS),
    }
    return jwt.encode(payload, get_settings().JWT_SECRET, algorithm=JWT_ALGORITHM)


def read_session_token(token: str) -> Optional[Session]:
    if not token:
        return None
    try:
        p = jwt.decode(token, get_settings().JWT_SECRET, algorithms=[JWT_ALGORITHM], audience=_AUDIENCE)
        return Session(int(p["sub"]), p["role"], p.get("sid"), int(p["v"]))
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        return None


def valid_slug(slug: str) -> bool:
    return bool(SLUG_RE.match(slug or "")) and slug not in RESERVED_SLUGS


class LoginThrottle:
    """At most 8 failed sign-ins per email (and per client IP) in 15 minutes."""

    WINDOW = 15 * 60
    LIMIT = 8

    def __init__(self):
        self._fails: dict[str, deque] = defaultdict(deque)

    def _prune(self, key: str) -> deque:
        q = self._fails[key]
        cutoff = time.monotonic() - self.WINDOW
        while q and q[0] < cutoff:
            q.popleft()
        return q

    def blocked(self, *keys: str) -> bool:
        return any(len(self._prune(k)) >= self.LIMIT for k in keys if k)

    def fail(self, *keys: str) -> None:
        now = time.monotonic()
        for k in keys:
            if k:
                self._prune(k).append(now)

    def clear(self, *keys: str) -> None:
        for k in keys:
            self._fails.pop(k, None)


login_throttle = LoginThrottle()
