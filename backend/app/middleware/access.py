"""
Mad Album access guard (replaces the old single-password studio guard).

First line of defence, decided from the signed session cookie alone:
  - /api/platform/*, /docs, /platform       -> platform owner only
  - every other /api route                   -> a signed-in studio, EXCEPT
    the few calls a client album makes, each of which checks the album's
    own access token itself (deny by default: new routes are never public
    by accident)
  - /admin                                   -> a signed-in studio
Routes then load the user and studio from the database (app/api/deps.py),
which is where pausing, deactivation and password changes take effect.
"""

import re

from starlette.responses import JSONResponse, RedirectResponse

from app.services.sessions import COOKIE_NAME, read_session_token

_PUBLIC_API = (
    ("POST", re.compile(r"^/api/gallery/access/?$")),
    ("GET", re.compile(r"^/api/gallery/link/[^/]+/?$")),
    ("GET", re.compile(r"^/api/gallery/legacy/[^/]+/?$")),
    ("GET", re.compile(r"^/api/gallery/download/?$")),
    ("GET", re.compile(r"^/api/photos/event/\d+/?$")),
    ("POST", re.compile(r"^/api/photos/search/?$")),
    ("POST", re.compile(r"^/api/auth/login/?$")),
    ("POST", re.compile(r"^/api/auth/logout/?$")),
    ("GET", re.compile(r"^/api/auth/register/?$")),
    ("POST", re.compile(r"^/api/auth/register(/resend|/verify)?/?$")),
    ("GET", re.compile(r"^/api/auth/me/?$")),
    ("GET", re.compile(r"^/api/auth/logout-redirect/?$")),
)


def _is_public_api(method: str, path: str) -> bool:
    return any(m == method and rx.match(path) for m, rx in _PUBLIC_API)


def required_role(path: str, method: str):
    """None (public), 'studio' or 'owner'."""
    if path.startswith("/api/platform/") or path == "/api/platform":
        return "owner"
    if path in ("/docs", "/redoc", "/openapi.json") or path.startswith("/docs/"):
        return "owner"
    if path == "/platform" or path.startswith("/platform/"):
        return "owner"
    if path.startswith("/api/") or path == "/api":
        if method == "OPTIONS" or _is_public_api(method, path):
            return None
        return "studio"
    if path == "/admin" or path.startswith("/admin/"):
        return "studio"
    return None


def _is_page(path: str) -> bool:
    return not path.startswith("/api") and path not in ("/openapi.json",)


class AccessMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        path = scope.get("path", "")
        method = scope.get("method", "GET")

        # Old studio sign-in addresses
        if path in ("/admin/login", "/admin/signin", "/admin/logout", "/logout"):
            target = "/api/auth/logout-redirect" if path.endswith("logout") else "/login"
            return await RedirectResponse(target, status_code=303)(scope, receive, send)

        need = required_role(path, method)
        if need:
            cookies = {}
            for item in dict(scope.get("headers", [])).get(b"cookie", b"").split(b";"):
                if b"=" in item:
                    k, v = item.strip().split(b"=", 1)
                    cookies[k.decode("latin-1")] = v.decode("latin-1")
            session = read_session_token(cookies.get(COOKIE_NAME, ""))
            if not session or session.role != need:
                if _is_page(path):
                    return await RedirectResponse("/login", status_code=303)(scope, receive, send)
                msg = "Please sign in." if not session else "You don't have access to this."
                return await JSONResponse(
                    {"detail": msg}, status_code=401 if not session else 403,
                    headers={"Cache-Control": "no-store"},
                )(scope, receive, send)

        async def no_store(message):
            if need and message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers.append((b"cache-control", b"private, no-store"))
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, receive, no_store)
