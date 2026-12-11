"""One consistent error format for the whole API:
   {"error": {"code": "...", "message": "...", "details": {...}}}"""
from datetime import datetime, timezone

from flask import jsonify


class ApiError(Exception):
    """Raise this anywhere; the error handler in app.py turns it into JSON."""

    def __init__(self, status, code, message, details=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.details = details


def error_response(status, code, message, details=None):
    body = {"error": {"code": code, "message": message}}
    if details:
        body["error"]["details"] = details
    return jsonify(body), status


def utcnow():
    return datetime.now(timezone.utc)


def iso(dt):
    """datetime -> ISO string (MongoDB returns naive datetimes that are really UTC)."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat().replace("+00:00", "Z")
