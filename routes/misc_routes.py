"""Public and admin endpoints."""
from flask import Blueprint, current_app, jsonify

from db import check_connection, get_db
from routes.auth_routes import public_user
from services.analysis_service import glossary
from services.reference_data import DISCLAIMER
from utils.decorators import role_required, token_required

bp = Blueprint("misc", __name__)


@bp.get("/api/health")
def health():
    ok = check_connection(current_app)
    return jsonify({"status": "ok" if ok else "degraded", "database": "connected" if ok else "unreachable"}), (200 if ok else 503)


@bp.get("/api/glossary")
def get_glossary():
    return jsonify({"tests": glossary(), "disclaimer": DISCLAIMER})


@bp.get("/api/admin/users")
@token_required
@role_required("admin")
def admin_list_users():
    """Example of a role-protected route: only users whose role is 'admin' may call it."""
    users = get_db().users.find().sort("created_at", -1).limit(200)
    return jsonify({"users": [public_user(u) for u in users]})
