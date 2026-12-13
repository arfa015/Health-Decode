"""Public and admin endpoints."""
from flask import Blueprint, current_app, g, jsonify, request

from db import check_connection, get_db
from routes.auth_routes import public_user
from services import ask_service
from services.analysis_service import glossary
from services.reference_data import DISCLAIMER
from utils.decorators import role_required, token_required
from utils.responses import ApiError
from utils.validators import clean_profile, require_json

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


def _my_reports(profile=None):
    """The current user's reports (both schemas), newest first."""
    from routes.report_routes import _profile_matches, _report_owner_query, _sort_key
    docs = [d for d in get_db().reports.find(_report_owner_query(g.current_user["_id"]))
            if _profile_matches(d, profile)]
    docs.sort(key=_sort_key, reverse=True)
    return docs


@bp.post("/api/ask")
@token_required
def ask():
    """Answer a plain-language question using the glossary and the user's saved reports."""
    from routes.report_routes import _imported_results
    data = require_json()
    question = data.get("question")
    if not isinstance(question, str) or not (1 <= len(question.strip()) <= 500):
        raise ApiError(400, "validation_error", "question must be text of 1-500 characters.", {"field": "question"})
    profile = clean_profile(data.get("profile"), default=None)
    return jsonify(ask_service.answer(question, _my_reports(profile), _imported_results))


@bp.get("/api/ask/suggestions")
@token_required
def ask_suggestions():
    from routes.report_routes import _imported_results
    profile = clean_profile(request.args.get("profile"), default=None)
    return jsonify({"suggestions": ask_service.suggestions(_my_reports(profile), _imported_results)})
