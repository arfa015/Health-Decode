"""Route guards.  Put @token_required under @bp.route(...) to protect a route."""
from functools import wraps

import jwt
from bson import ObjectId
from bson.errors import InvalidId
from flask import g, request

from db import get_db
from utils.jwt_helper import decode_access_token
from utils.responses import ApiError


def _read_bearer_token():
    header = request.headers.get("Authorization", "")
    parts = header.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise ApiError(401, "token_missing", "Send the header 'Authorization: Bearer <token>'.")
    return parts[1]


def token_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = _read_bearer_token()
        try:
            payload = decode_access_token(token)
        except jwt.ExpiredSignatureError:
            raise ApiError(401, "token_expired", "Your session has expired. Please log in again.")
        except jwt.InvalidTokenError:
            raise ApiError(401, "token_invalid", "Invalid token.")

        db = get_db()
        if db.revoked_tokens.find_one({"jti": payload["jti"]}):
            raise ApiError(401, "token_revoked", "You have been logged out. Please log in again.")
        try:
            user = db.users.find_one({"_id": ObjectId(payload["sub"])})
        except (InvalidId, TypeError):
            user = None
        if not user or not user.get("is_active", True):
            raise ApiError(401, "user_not_found", "This account no longer exists.")

        g.current_user = user      # full user document (fresh role from the database)
        g.token_payload = payload  # decoded token (jti, exp, ...)
        return fn(*args, **kwargs)

    return wrapper


def role_required(*roles):
    """Use AFTER @token_required:  @token_required  @role_required("admin")"""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if g.current_user.get("role") not in roles:
                raise ApiError(403, "forbidden", "You do not have permission to do this.")
            return fn(*args, **kwargs)

        return wrapper

    return decorator
