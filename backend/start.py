"""Apply database migrations and start the Mad Album web application."""
import os
import subprocess
import sys

# Logins live in the database now (studios + owner). First-start accounts come
# from PLATFORM_OWNER_EMAIL/PASSWORD and ADMIN_PASSWORD; see app/services/bootstrap.py.

subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
os.execv(
    sys.executable,
    [
        sys.executable,
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        "0.0.0.0",
        "--port",
        os.environ.get("PORT", "8080"),
        "--workers",
        "1",
        "--proxy-headers",
    ],
)
