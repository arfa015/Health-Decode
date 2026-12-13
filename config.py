"""Central place for all settings. Values come from environment variables
(loaded from the .env file), so no secret is ever written in the code."""
import os
from pathlib import Path

from dotenv import load_dotenv

# Read the .env file next to this file (not whatever folder Flask was started from).
# Note: a CORS_ORIGINS line in .env REPLACES DEFAULT_CORS below - it does not add to it.
load_dotenv(Path(__file__).resolve().with_name(".env"))

# Local Vite dev server addresses. These are always allowed, even when .env sets its own
# CORS_ORIGINS list, so an old .env copied from .env.example cannot block local login.
LOCAL_DEV_ORIGINS = (
    "http://127.0.0.1:3001",
    "http://localhost:3001",
)

DEFAULT_CORS = (
    "https://healthdecode-fukiiwu5.manus.space,"
    "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5500,"
    "http://localhost:3001,http://127.0.0.1:3001"
)


def _cors_origins() -> list:
    origins = [o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", DEFAULT_CORS).split(",") if o.strip()]
    for origin in LOCAL_DEV_ORIGINS:
        if origin not in origins:
            origins.append(origin)
    return origins


class ConfigError(RuntimeError):
    """Raised when a required setting is missing or unsafe."""


def load_config() -> dict:
    secret = os.getenv("JWT_SECRET", "")
    if len(secret) < 32 or secret.startswith("PASTE_"):
        raise ConfigError(
            "JWT_SECRET is missing or too short (need 32+ characters). Create one with:\n"
            '  python -c "import secrets; print(secrets.token_hex(32))"\n'
            "and put it in your .env file as JWT_SECRET=..."
        )
    return {
        "JWT_SECRET": secret,
        "JWT_ALGORITHM": "HS256",
        "JWT_EXPIRES_SECONDS": int(os.getenv("JWT_EXPIRES_SECONDS", "3600")),  # 1 hour
        "MONGO_URI": os.getenv("MONGO_URI", "mongodb://localhost:27017"),
        "MONGO_DB_NAME": os.getenv("MONGO_DB_NAME", "healthDecode"),
        "CORS_ORIGINS": _cors_origins(),
        "TESSERACT_CMD": os.getenv("TESSERACT_CMD", "").strip(),
        # Flask refuses any request body bigger than this (10 MB, same as the frontend).
        "MAX_CONTENT_LENGTH": 10 * 1024 * 1024,
        "MAX_PDF_PAGES": 10,
    }
