
import re
from datetime import datetime, timezone

from bson import ObjectId
from flask import Blueprint, current_app, g, jsonify, request
from pymongo.errors import DuplicateKeyError
from werkzeug.security import generate_password_hash, check_password_hash

from utils.jwt_helper import create_access_token
from utils.decorators import token_required
from utils.responses import ApiError
from utils.validators import check_password_strength, clean_email, clean_name, require_json


bp = Blueprint("auth", __name__, url_prefix="/api/auth")

# Used when an email does not exist, to reduce timing differences
# between existing and non-existing accounts.
_DUMMY_HASH = generate_password_hash(
    "dummy-password-that-is-never-used",
    method="scrypt"
)


def _db():
    return current_app.extensions["mongo_db"]


def _now():
    return datetime.now(timezone.utc)


def _error(message, status_code):
    return jsonify({
        "success": False,
        "message": message
    }), status_code


def _hash_password(password):
    return generate_password_hash(password, method="scrypt")


def _check_password(stored_hash, password):
    if not stored_hash:
        return False

    try:
        return check_password_hash(stored_hash, password)
    except (ValueError, TypeError):
        return False


def public_user(user):
    """Return safe user information without exposing the password hash."""
    created = user.get("createdAt") or user.get("created_at")

    return {
        "id": str(user["_id"]),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "role": user.get("role", "patient"),
        "created_at": created.isoformat() if created else None
    }


def _token_response(user, status_code, message):
    return jsonify({
        "success": True,
        "message": message,
        "token": create_access_token(user),
        "token_type": "Bearer",
        "expires_in": current_app.config["JWT_EXPIRES_SECONDS"],
        "user": public_user(user)
    }), status_code


def _require_password(user, password, field="password"):
    if not isinstance(password, str) or not password:
        raise ApiError(400, "validation_error", "Password is required.", {"field": field})
    if not _check_password(user.get("passwordHash"), password):
        raise ApiError(401, "invalid_credentials", "The password is incorrect.", {"field": field})


@bp.post("/register")
def register():
    data = require_json()
    name = clean_name(data.get("name"))
    email = clean_email(data.get("email"))
    password = check_password_strength(data.get("password"))
    confirm = data.get("confirm_password")
    if confirm not in (None, "") and confirm != password:
        raise ApiError(400, "validation_error", "Passwords do not match.", {"field": "confirm_password"})

    now = _now()
    user = {
        "name": name,
        "email": email,
        "passwordHash": _hash_password(password),
        "role": "patient",          # never taken from the request (see DATABASE_HANDOFF.md)
        "createdAt": now,
        "updatedAt": now,
        "is_active": True
    }
    try:
        user["_id"] = _db().users.insert_one(user).inserted_id
    except DuplicateKeyError:
        raise ApiError(409, "email_exists", "An account with this email already exists.", {"field": "email"})

    return _token_response(user, 201, "Registration successful.")


@bp.post("/login")
def login():
    data = require_json()
    email, password = data.get("email"), data.get("password")
    if not isinstance(email, str) or not isinstance(password, str) or not email.strip() or not password:
        raise ApiError(400, "validation_error", "Email and password are required.")

    user = _db().users.find_one({"email": email.strip().lower()})
    stored_hash = user.get("passwordHash") if user else None
    # Always run a hash check so unknown emails take as long as wrong passwords.
    password_matches = _check_password(stored_hash or _DUMMY_HASH, password)
    if not user or not password_matches:
        raise ApiError(401, "invalid_credentials", "Invalid email or password.")
    if user.get("is_active", True) is False:
        raise ApiError(403, "account_inactive", "This account is inactive.")

    return _token_response(user, 200, "Login successful.")


@bp.post("/logout")
@token_required
def logout():
    payload = g.token_payload
    expires_at = payload.get("exp")
    if expires_at:
        expires_at = datetime.fromtimestamp(expires_at, tz=timezone.utc)
        # Store the token ID so it cannot be used again.
        _db().revoked_tokens.update_one(
            {"jti": payload["jti"]},
            {"$setOnInsert": {"jti": payload["jti"], "user_id": str(g.current_user["_id"]),
                              "expires_at": expires_at}},
            upsert=True
        )
    return jsonify({"success": True, "message": "Logged out."}), 200


@bp.get("/me")
@token_required
def get_me():
    return jsonify({"success": True, "user": public_user(g.current_user)}), 200


@bp.patch("/me")
@token_required
def update_me():
    data = require_json()
    updates = {}
    if "name" in data:
        updates["name"] = clean_name(data["name"])
    if "email" in data:
        email = clean_email(data["email"])
        if email != g.current_user.get("email"):
            if _db().users.find_one({"email": email, "_id": {"$ne": g.current_user["_id"]}}):
                raise ApiError(409, "email_exists", "An account with this email already exists.", {"field": "email"})
            updates["email"] = email
    if not updates:
        raise ApiError(400, "validation_error", "Send a new name and/or email.")

    updates["updatedAt"] = _now()
    try:
        _db().users.update_one({"_id": g.current_user["_id"]}, {"$set": updates})
    except DuplicateKeyError:
        raise ApiError(409, "email_exists", "An account with this email already exists.", {"field": "email"})
    updated_user = _db().users.find_one({"_id": g.current_user["_id"]})
    return jsonify({"success": True, "message": "Profile updated.", "user": public_user(updated_user)}), 200


@bp.post("/change-password")
@token_required
def change_password():
    data = require_json()
    current_password = data.get("current_password")
    user = _db().users.find_one({"_id": g.current_user["_id"]})
    _require_password(user, current_password, field="current_password")
    try:
        new_password = check_password_strength(data.get("new_password"))
    except ApiError as e:
        e.details = {"field": "new_password"}
        raise
    if current_password == new_password:
        raise ApiError(400, "validation_error", "New password must be different from the current password.",
                       {"field": "new_password"})
    _db().users.update_one({"_id": user["_id"]},
                           {"$set": {"passwordHash": _hash_password(new_password), "updatedAt": _now()}})
    return jsonify({"success": True, "message": "Password changed."}), 200


@bp.delete("/me")
@token_required
def delete_me():
    """Delete the account and every report it owns. Requires the current password."""
    data = request.get_json(silent=True) or {}
    db = _db()
    user = db.users.find_one({"_id": g.current_user["_id"]})
    _require_password(user, data.get("password"))
    user_id = user["_id"]

    # Support the imported camelCase schema and older snake_case records.
    owner = {"$or": [{"userId": user_id}, {"user_id": user_id}]}
    report_ids = [r["_id"] for r in db.reports.find(owner, {"_id": 1})]
    if report_ids:
        db.testResults.delete_many({"$or": [{"reportId": {"$in": report_ids}},
                                            {"report_id": {"$in": report_ids}}]})
    db.reports.delete_many(owner)
    db.users.delete_one({"_id": user_id})
    return jsonify({"success": True, "message": "Account and all saved reports deleted."}), 200
