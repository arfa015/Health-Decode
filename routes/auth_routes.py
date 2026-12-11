
import re
from datetime import datetime, timezone

from bson import ObjectId
from flask import Blueprint, current_app, g, jsonify, request
from pymongo.errors import DuplicateKeyError
from werkzeug.security import generate_password_hash, check_password_hash

from utils.jwt_helper import create_access_token
from utils.decorators import token_required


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


def _get_json():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return None

    return data


def _valid_email(email):
    return bool(
        isinstance(email, str)
        and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email.strip())
    )


def _valid_password(password):
    return (
        isinstance(password, str)
        and len(password) >= 8
        and len(password.encode("utf-8")) <= 256
    )


@bp.post("/register")
def register():
    data = _get_json()

    if data is None:
        return _error("A valid JSON body is required.", 400)

    name = data.get("name", "")
    email = data.get("email", "")
    password = data.get("password", "")

    if not isinstance(name, str) or not name.strip():
        return _error("Name is required.", 400)

    name = name.strip()

    if len(name) > 100:
        return _error("Name must be 100 characters or fewer.", 400)

    if not _valid_email(email):
        return _error("Enter a valid email address.", 400)

    email = email.strip().lower()

    if not _valid_password(password):
        return _error(
            "Password must be at least 8 characters and no more than 256 bytes.",
            400
        )

    now = _now()

    user = {
        "name": name,
        "email": email,
        "passwordHash": _hash_password(password),
        "role": "patient",
        "createdAt": now,
        "updatedAt": now,
        "is_active": True
    }

    try:
        result = _db().users.insert_one(user)
        user["_id"] = result.inserted_id
    except DuplicateKeyError:
        return _error("An account with this email already exists.", 409)

    token = create_access_token(user)

    return jsonify({
        "success": True,
        "message": "Registration successful.",
        "token": token,
        "user": public_user(user)
    }), 201


@bp.post("/login")
def login():
    data = _get_json()

    if data is None:
        return _error("A valid JSON body is required.", 400)

    email = data.get("email", "")
    password = data.get("password", "")

    if not isinstance(email, str) or not isinstance(password, str):
        return _error("Email and password are required.", 400)

    email = email.strip().lower()

    if not email or not password:
        return _error("Email and password are required.", 400)

    user = _db().users.find_one({"email": email})

    # Existing database records use passwordHash (camelCase).
    stored_hash = user.get("passwordHash") if user else None

    password_matches = _check_password(
        stored_hash or _DUMMY_HASH,
        password
    )

    if not user or not password_matches:
        return _error("Invalid email or password.", 401)

    if user.get("is_active", True) is False:
        return _error("This account is inactive.", 403)

    token = create_access_token(user)

    return jsonify({
        "success": True,
        "message": "Login successful.",
        "token": token,
        "user": public_user(user)
    }), 200


@bp.post("/logout")
@token_required
def logout():
    payload = g.token_payload

    expires_at = payload.get("exp")

    if expires_at:
        expires_at = datetime.fromtimestamp(
            expires_at,
            tz=timezone.utc
        )

        # Store the token ID so it cannot be used again.
        _db().revoked_tokens.update_one(
            {"jti": payload["jti"]},
            {
                "$setOnInsert": {
                    "jti": payload["jti"],
                    "user_id": str(g.current_user["_id"]),
                    "expires_at": expires_at
                }
            },
            upsert=True
        )

    return jsonify({
        "success": True,
        "message": "Logout successful."
    }), 200


@bp.get("/me")
@token_required
def get_me():
    return jsonify({
        "success": True,
        "user": public_user(g.current_user)
    }), 200


@bp.patch("/me")
@token_required
def update_me():
    data = _get_json()

    if data is None:
        return _error("A valid JSON body is required.", 400)

    updates = {}

    if "name" in data:
        name = data["name"]

        if not isinstance(name, str) or not name.strip():
            return _error("Name cannot be empty.", 400)

        name = name.strip()

        if len(name) > 100:
            return _error("Name must be 100 characters or fewer.", 400)

        updates["name"] = name

    if not updates:
        return _error("No valid profile fields were provided.", 400)

    updates["updatedAt"] = _now()

    _db().users.update_one(
        {"_id": g.current_user["_id"]},
        {"$set": updates}
    )

    updated_user = _db().users.find_one({
        "_id": g.current_user["_id"]
    })

    return jsonify({
        "success": True,
        "message": "Profile updated successfully.",
        "user": public_user(updated_user)
    }), 200


@bp.post("/change-password")
@token_required
def change_password():
    data = _get_json()

    if data is None:
        return _error("A valid JSON body is required.", 400)

    current_password = data.get("current_password", "")
    new_password = data.get("new_password", "")

    if not isinstance(current_password, str):
        return _error("Current password is required.", 400)

    if not isinstance(new_password, str):
        return _error("New password is required.", 400)

    user = _db().users.find_one({
        "_id": g.current_user["_id"]
    })

    stored_hash = user.get("passwordHash")

    if not _check_password(stored_hash, current_password):
        return _error("Current password is incorrect.", 401)

    if not _valid_password(new_password):
        return _error(
            "New password must be at least 8 characters and no more than 256 bytes.",
            400
        )

    if current_password == new_password:
        return _error(
            "New password must be different from the current password.",
            400
        )

    _db().users.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "passwordHash": _hash_password(new_password),
                "updatedAt": _now()
            }
        }
    )

    return jsonify({
        "success": True,
        "message": "Password changed successfully."
    }), 200


@bp.delete("/me")
@token_required
def delete_me():
    db = _db()
    user_id = g.current_user["_id"]

    # Support the imported camelCase schema and older snake_case records.
    reports = list(db.reports.find({
        "$or": [
            {"userId": user_id},
            {"user_id": user_id}
        ]
    }, {"_id": 1}))

    report_ids = [report["_id"] for report in reports]

    # Delete test results belonging to the user's reports first.
    if report_ids:
        db.testResults.delete_many({
            "$or": [
                {"reportId": {"$in": report_ids}},
                {"report_id": {"$in": report_ids}}
            ]
        })

    db.reports.delete_many({
        "$or": [
            {"userId": user_id},
            {"user_id": user_id}
        ]
    })

    db.users.delete_one({"_id": user_id})

    return jsonify({
        "success": True,
        "message": "Account and associated reports deleted successfully."
    }), 200
