"""Central place for all settings. Values come from environment variables
(loaded from the .env file), so no secret is ever written in the code."""
import os
from dotenv import load_dotenv

load_dotenv()  # reads the .env file in the project folder (if it exists)

DEFAULT_CORS = (
    "https://healthdecode-fukiiwu5.manus.space,"
    "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5500"
)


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
        "CORS_ORIGINS": [o.strip() for o in os.getenv("CORS_ORIGINS", DEFAULT_CORS).split(",") if o.strip()],
        "TESSERACT_CMD": os.getenv("TESSERACT_CMD", "").strip(),
        # Flask refuses any request body bigger than this (10 MB, same as the frontend).
        "MAX_CONTENT_LENGTH": 10 * 1024 * 1024,
        "MAX_PDF_PAGES": 10,
    }
