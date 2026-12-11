
"""Report endpoints (prefix: /api/reports).
Every route requires a valid token and only accesses the logged-in user's reports.
Supports both imported camelCase records and native Flask reports.
"""

import re

from bson import ObjectId
from bson.errors import InvalidId
from flask import Blueprint, current_app, g, jsonify, request

from db import get_db
from services import analysis_service as analysis
from services.extraction_service import extract_text, validate_upload
from services.reference_data import DISCLAIMER
from utils.decorators import token_required
from utils.responses import ApiError, iso, utcnow
from utils.validators import clean_items, clean_sex, clean_title, require_json

bp = Blueprint("reports", __name__, url_prefix="/api/reports")


# ----------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------

def _object_id(value):
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise ApiError(404, "report_not_found", "Report not found.")


def _is_imported_report(doc):
    return "userId" in doc


def _report_owner_query(user_id):
    return {
        "$or": [
            {"userId": user_id},
            {"user_id": user_id}
        ]
    }


def _own_report_or_404(report_id):
    doc = get_db().reports.find_one({
        "_id": _object_id(report_id),
        **_report_owner_query(g.current_user["_id"])
    })

    if not doc:
        raise ApiError(404, "report_not_found", "Report not found.")

    return doc


def _imported_results(doc):
    """Read test results stored separately for imported reports."""

    records = get_db().testResults.find({
        "reportId": doc["_id"]
    })

    results = []

    for record in records:
        results.append({
            "name": record.get("parameter", ""),
            "value": record.get("numericValue", record.get("value")),
            "unit": record.get("unit"),
            "reference_range": record.get("referenceRange"),
            "status": record.get("status", "UNKNOWN")
        })

    return results


def _serialize(doc, full=True):
    """Convert either report structure into a consistent API response."""

    if _is_imported_report(doc):
        created = doc.get("reportDate") or doc.get("createdAt")
        updated = doc.get("createdAt") or created

        out = {
            "id": str(doc["_id"]),
            "title": doc.get("reportName", "Imported report"),
            "source": "imported",
            "file_name": None,
            "file_type": None,
            "extraction_method": None,
            "sex": None,
            "summary": {
                "overall": str(doc.get("status", "unknown")).lower()
            },
            "created_at": iso(created) if created else None,
            "updated_at": iso(updated) if updated else None
        }

        if full:
            out["results"] = _imported_results(doc)
            out["disclaimer"] = DISCLAIMER

        return out

    out = {
        "id": str(doc["_id"]),
        "title": doc.get("title", "Untitled report"),
        "source": doc.get("source", "manual"),
        "file_name": doc.get("file_name"),
        "file_type": doc.get("file_type"),
        "extraction_method": doc.get("extraction_method"),
        "sex": doc.get("sex"),
        "summary": doc.get("summary", {}),
        "created_at": iso(doc["created_at"]),
        "updated_at": iso(doc["updated_at"])
    }

    if full:
        out["results"] = doc.get("results", [])
        out["disclaimer"] = doc.get("disclaimer", DISCLAIMER)

    return out


def _read_upload():
    """Validate multipart upload and return filename, kind and bytes."""

    file = request.files.get("file")

    if file is None or not file.filename:
        raise ApiError(
            400,
            "file_required",
            "Attach a file in the form field named 'file'."
        )

    data = file.read()
    kind = validate_upload(file.filename, data)

    return file.filename, kind, data


def _extract_rows(data, kind):
    text, method, pages = extract_text(
        data,
        kind,
        current_app.config
    )

    rows = analysis.parse_text(text)

    return rows, method, pages, text


def _save_report(
    items,
    sex,
    title,
    source,
    file_name=None,
    file_type=None,
    method="manual"
):
    results, summary = analysis.analyze_items(items, sex)
    now = utcnow()

    doc = {
        "user_id": g.current_user["_id"],
        "title": title,
        "source": source,
        "file_name": file_name,
        "file_type": file_type,
        "extraction_method": method,
        "sex": sex,
        "results": results,
        "summary": summary,
        "disclaimer": DISCLAIMER,
        "created_at": now,
        "updated_at": now
    }

    doc["_id"] = get_db().reports.insert_one(doc).inserted_id

    return doc


def _no_tests_error():
    return ApiError(
        422,
        "no_tests_found",
        "Text was read, but no known lab tests could be recognised. "
        "Try a clearer file or use manual entry."
    )


def _report_date(doc):
    """Get the appropriate date from either report structure."""

    if _is_imported_report(doc):
        return doc.get("reportDate") or doc.get("createdAt")

    return doc.get("created_at")


# ----------------------------------------------------------------
# Create reports
# ----------------------------------------------------------------

@bp.post("/extract")
@token_required
def extract():
    """Extract values from a file without saving the report."""

    _, kind, data = _read_upload()

    rows, method, pages, text = _extract_rows(data, kind)

    if not rows:
        raise _no_tests_error()

    items = [
        {
            key: row[key]
            for key in ("name", "value", "unit", "ref_low", "ref_high")
        }
        for row in rows
    ]

    return jsonify({
        "extraction_method": method,
        "pages": pages,
        "items": items,
        "text_preview": text[:500],
        "message": "Please review these values, then send them to POST /api/reports."
    })


@bp.post("")
@token_required
def create_report():
    """Save reviewed or manually entered test values."""

    data = require_json()

    items = clean_items(data.get("items"))
    sex = clean_sex(data.get("sex"))

    source = (
        "manual"
        if data.get("source", "manual") == "manual"
        else "upload"
    )

    title = clean_title(
        data.get("title"),
        "Manual entry" if source == "manual" else "Uploaded report"
    )

    file_name = (
        data.get("file_name")
        if isinstance(data.get("file_name"), str)
        else None
    )

    method = (
        "manual"
        if source == "manual"
        else "ocr_or_text_reviewed"
    )

    doc = _save_report(
        items,
        sex,
        title,
        source,
        file_name=(file_name or "")[:200] or None,
        method=method
    )

    return jsonify({
        "report": _serialize(doc)
    }), 201


@bp.post("/upload")
@token_required
def upload_report():
    """Upload, extract, analyse and save a report in one step."""

    filename, kind, data = _read_upload()

    sex = clean_sex(request.form.get("sex"))

    title = clean_title(
        request.form.get("title"),
        filename.rsplit(".", 1)[0][:120]
    )

    rows, method, _, _ = _extract_rows(data, kind)

    if not rows:
        raise _no_tests_error()

    doc = _save_report(
        rows,
        sex,
        title,
        "upload",
        file_name=filename[:200],
        file_type=filename.rsplit(".", 1)[1].lower(),
        method=method
    )

    return jsonify({
        "report": _serialize(doc)
    }), 201


# ----------------------------------------------------------------
# Read reports
# ----------------------------------------------------------------

@bp.get("")
@token_required
def list_reports():
    """List both imported and native reports belonging to the user."""

    try:
        page = max(int(request.args.get("page", 1)), 1)
        limit = min(max(int(request.args.get("limit", 10)), 1), 50)
    except ValueError:
        raise ApiError(
            400,
            "validation_error",
            "page and limit must be whole numbers."
        )

    user_id = g.current_user["_id"]
    col = get_db().reports

    docs = list(col.find(_report_owner_query(user_id)))

    search = request.args.get("search", "").strip()

    if search:
        pattern = re.compile(re.escape(search[:100]), re.IGNORECASE)

        docs = [
            doc for doc in docs
            if pattern.search(
                doc.get("reportName", "")
                if _is_imported_report(doc)
                else doc.get("title", "")
            )
        ]

    # Sort both schemas together by their respective date fields.
    docs.sort(
        key=lambda doc: _report_date(doc) or utcnow(),
        reverse=True
    )

    total = len(docs)

    start = (page - 1) * limit
    selected_docs = docs[start:start + limit]

    return jsonify({
        "reports": [
            _serialize(doc, full=False)
            for doc in selected_docs
        ],
        "page": page,
        "limit": limit,
        "total": total
    })


@bp.get("/<report_id>")
@token_required
def get_report(report_id):
    """Get one report and its results."""

    doc = _own_report_or_404(report_id)

    return jsonify({
        "report": _serialize(doc)
    })


# ----------------------------------------------------------------
# Health trends
# ----------------------------------------------------------------

@bp.get("/trends")
@token_required
def trends():
    """Return historical values of a test across the user's reports."""

    test = request.args.get("test", "").strip()

    if not test:
        raise ApiError(
            400,
            "validation_error",
            "Query parameter 'test' is required (e.g. ?test=hemoglobin)."
        )

    key = (
        test.lower()
        if test.lower() in analysis.TESTS
        else analysis.find_test(test)[0]
    )

    if not key:
        raise ApiError(
            404,
            "unknown_test",
            "That test is not in the glossary."
        )

    user_id = g.current_user["_id"]

    reports = list(
        get_db().reports.find(_report_owner_query(user_id))
    )

    reports.sort(
        key=lambda doc: _report_date(doc) or utcnow()
    )

    points = []

    for doc in reports:
        report_date = _report_date(doc)

        if _is_imported_report(doc):
            for result in _imported_results(doc):
                result_key = analysis.find_test(result["name"])[0]

                if result_key == key:
                    points.append({
                        "report_id": str(doc["_id"]),
                        "date": iso(report_date),
                        "value": result["value"],
                        "unit": result["unit"],
                        "status": result["status"]
                    })
                    break

        else:
            for result in doc.get("results", []):
                if result.get("test_key") == key:
                    points.append({
                        "report_id": str(doc["_id"]),
                        "date": iso(report_date),
                        "value": result["value"],
                        "unit": result["unit"],
                        "status": result["status"]
                    })
                    break

    return jsonify({
        "test_key": key,
        "name": analysis.TESTS[key]["name"],
        "points": points
    })


# ----------------------------------------------------------------
# Update and delete
# ----------------------------------------------------------------

@bp.put("/<report_id>")
@token_required
def update_report(report_id):
    """Update values in a report created by this backend."""

    doc = _own_report_or_404(report_id)

    # Imported reports are kept unchanged to preserve original data.
    if _is_imported_report(doc):
        raise ApiError(
            409,
            "imported_report_read_only",
            "Imported sample reports cannot be edited."
        )

    data = require_json()

    items = clean_items(data.get("items"))

    sex = (
        clean_sex(data.get("sex"))
        if "sex" in data
        else doc.get("sex")
    )

    title = clean_title(data.get("title"), doc["title"])

    results, summary = analysis.analyze_items(items, sex)

    get_db().reports.update_one(
        {"_id": doc["_id"]},
        {
            "$set": {
                "results": results,
                "summary": summary,
                "sex": sex,
                "title": title,
                "updated_at": utcnow()
            }
        }
    )

    updated_doc = get_db().reports.find_one({
        "_id": doc["_id"]
    })

    return jsonify({
        "report": _serialize(updated_doc)
    })


@bp.delete("/<report_id>")
@token_required
def delete_report(report_id):
    """Delete a report and its associated test results if imported."""

    doc = _own_report_or_404(report_id)

    if _is_imported_report(doc):
        get_db().testResults.delete_many({
            "reportId": doc["_id"]
        })

    get_db().reports.delete_one({
        "_id": doc["_id"]
    })

    return jsonify({
        "message": "Report deleted."
    })
