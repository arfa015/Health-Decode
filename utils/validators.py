"""Input checks. Never trust data coming from the browser."""
import math
import re

from utils.responses import ApiError

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
ALLOWED_SEX = {"male", "female"}
MAX_ITEMS = 100


def require_json():
    from flask import request
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError(400, "invalid_json", "Request body must be a JSON object.")
    return data


def clean_email(value) -> str:
    if not isinstance(value, str):
        raise ApiError(400, "validation_error", "Email is required.", {"field": "email"})
    email = value.strip().lower()
    if len(email) > 254 or not EMAIL_RE.match(email):
        raise ApiError(400, "validation_error", "Enter a valid email address.", {"field": "email"})
    return email


def clean_name(value) -> str:
    if not isinstance(value, str) or not (2 <= len(value.strip()) <= 100):
        raise ApiError(400, "validation_error", "Name must be 2-100 characters.", {"field": "name"})
    return " ".join(value.split())



def check_password_strength(value) -> str:
    if not isinstance(value, str):
        raise ApiError(
            400, "validation_error",
            "Password is required.",
            {"field": "password"}
        )

    if len(value) < 8:
        raise ApiError(
            400, "validation_error",
            "Password must be at least 8 characters.",
            {"field": "password"}
        )

    if len(value.encode("utf-8")) > 256:
        raise ApiError(
            400, "validation_error",
            "Password is too long (max 256 bytes).",
            {"field": "password"}
        )

    if not (
        re.search(r"[A-Za-z]", value)
        and re.search(r"\d", value)
    ):
        raise ApiError(
            400, "validation_error",
            "Password must contain letters and numbers.",
            {"field": "password"}
        )

    return value



def clean_sex(value):
    if value in (None, ""):
        return None
    v = str(value).strip().lower()
    if v not in ALLOWED_SEX:
        raise ApiError(400, "validation_error", "sex must be 'male' or 'female' (or omitted).", {"field": "sex"})
    return v


ALLOWED_PROFILES = ("Self", "Mother", "Father", "Family")


def clean_profile(value, default="Self"):
    """Family profile tag a report belongs to (keeps trends separate per person)."""
    if value in (None, ""):
        return default
    v = str(value).strip().capitalize()
    if v not in ALLOWED_PROFILES:
        raise ApiError(400, "validation_error",
                       "profile must be one of: " + ", ".join(ALLOWED_PROFILES) + ".", {"field": "profile"})
    return v


def _number(value, field, index):
    if isinstance(value, bool):
        raise ApiError(400, "validation_error", f"{field} must be a number.", {"item": index, "field": field})
    try:
        num = float(str(value).replace(",", "")) if isinstance(value, str) else float(value)
    except (TypeError, ValueError):
        raise ApiError(400, "validation_error", f"{field} must be a number.", {"item": index, "field": field})
    if not math.isfinite(num) or abs(num) > 1e9:
        raise ApiError(400, "validation_error", f"{field} is out of range.", {"item": index, "field": field})
    return num


def clean_items(items):
    """Validate the list of test rows the frontend sends (manual entry or reviewed OCR table)."""
    if not isinstance(items, list) or not items:
        raise ApiError(400, "validation_error", "items must be a non-empty list.", {"field": "items"})
    if len(items) > MAX_ITEMS:
        raise ApiError(400, "validation_error", f"At most {MAX_ITEMS} items are allowed.", {"field": "items"})
    cleaned = []
    for i, it in enumerate(items):
        if not isinstance(it, dict):
            raise ApiError(400, "validation_error", "Each item must be an object.", {"item": i})
        name = it.get("name")
        if not isinstance(name, str) or not (1 <= len(name.strip()) <= 100):
            raise ApiError(400, "validation_error", "Each item needs a name (1-100 chars).", {"item": i, "field": "name"})
        unit = it.get("unit")
        if unit is not None and (not isinstance(unit, str) or len(unit) > 25):
            raise ApiError(400, "validation_error", "unit must be text up to 25 chars.", {"item": i, "field": "unit"})
        row = {
            "name": name.strip(),
            "value": _number(it.get("value"), "value", i),
            "unit": (unit or "").strip() or None,
            "ref_low": None,
            "ref_high": None,
        }
        for key in ("ref_low", "ref_high"):
            if it.get(key) not in (None, ""):
                row[key] = _number(it[key], key, i)
        if row["ref_low"] is not None and row["ref_high"] is not None and row["ref_low"] > row["ref_high"]:
            raise ApiError(400, "validation_error", "ref_low cannot be greater than ref_high.", {"item": i})
        cleaned.append(row)
    return cleaned


def clean_title(value, default):
    if value in (None, ""):
        return default
    if not isinstance(value, str) or len(value.strip()) > 120:
        raise ApiError(400, "validation_error", "title must be text up to 120 chars.", {"field": "title"})
    return value.strip()
