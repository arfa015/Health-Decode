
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
from utils.validators import clean_items, clean_profile, clean_sex, clean_title, require_json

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


def _profile_matches(doc, profile):
    """Imported (camelCase) reports have no profile tag; they belong to 'Self'."""
    if not profile:
        return True
    return (doc.get("profile") or "Self") == profile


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
        name = record.get("parameter", "") or "Unnamed test"
        value = _to_number(record.get("numericValue", record.get("value")))
        reference = record.get("referenceRange")
        lab_status = _IMPORTED_STATUS.get(
            str(record.get("status", "")).strip().upper(), "unknown"
        )

        if value is None:
            # Nothing numeric to analyse: pass the stored values through.
            results.append({
                "test_key": None, "name": name, "category": None,
                "value": record.get("value"), "unit": record.get("unit"),
                "ref_low": None, "ref_high": None, "ref_source": None,
                "reference_range": reference, "status": lab_status,
                "explanation": None, "note": None,
            })
            continue

        low, high = _parse_range(reference)
        item = {"name": name, "value": value, "unit": record.get("unit")}
        if low is not None or high is not None:
            item.update(ref_low=low, ref_high=high)

        # Same analysis as native reports: canonical name, glossary key,
        # status in the app's vocabulary and a plain-language explanation.
        result = analysis.analyze_item(item)
        if result["status"] == "unknown" and lab_status != "unknown":
            result["status"] = lab_status
        result["reference_range"] = reference
        results.append(result)

    return results


# Status words used by the imported (camelCase) testResults collection.
_IMPORTED_STATUS = {
    "BELOW RANGE": "low", "LOW": "low",
    "ABOVE RANGE": "high", "HIGH": "high",
    "WITHIN RANGE": "normal", "NORMAL": "normal",
}

_NUM = r"(-?\d+(?:\.\d+)?)"


def _to_number(raw):
    if isinstance(raw, bool):
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    try:
        return float(str(raw).strip())
    except (TypeError, ValueError):
        return None


def _parse_range(text):
    """Read '12-16', 'Below 200', '< 200', 'Above 40', '>= 40' into (low, high)."""
    if not isinstance(text, str):
        return None, None
    t = text.strip().lower()
    m = re.fullmatch(_NUM + r"\s*(?:-|–|to)\s*" + _NUM, t)
    if m:
        return float(m.group(1)), float(m.group(2))
    m = re.fullmatch(r"(?:below|under|less than|<=?|up to)\s*" + _NUM, t)
    if m:
        return None, float(m.group(1))
    m = re.fullmatch(r"(?:above|over|more than|greater than|>=?)\s*" + _NUM, t)
    if m:
        return float(m.group(1)), None
    return None, None


def _imported_summary(results):
    summary = {"total": len(results), "normal": 0, "low": 0, "high": 0, "unknown": 0}
    for r in results:
        summary[r["status"] if r["status"] in summary else "unknown"] += 1
    summary["needs_review"] = summary["low"] + summary["high"]
    return summary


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
            "profile": "Self",
            "created_at": iso(created) if created else None,
            "updated_at": iso(updated) if updated else None
        }

        results = _imported_results(doc)
        out["summary"] = {
            **_imported_summary(results),
            "overall": str(doc.get("status", "unknown")).lower(),
        }

        if full:
            out["results"] = results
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
        "profile": doc.get("profile", "Self"),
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
    method="manual",
    profile="Self"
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
        "profile": profile,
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


def _sort_key(doc):
    """Date first; the ObjectId breaks ties between reports saved in the same millisecond."""
    date = _report_date(doc) or utcnow()
    if date.tzinfo is not None:
        date = date.replace(tzinfo=None)
    return (date, doc["_id"])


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
    profile = clean_profile(data.get("profile"))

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
        file_type=(
            file_name.rsplit(".", 1)[1].lower()[:10]
            if file_name and "." in file_name else None
        ),
        method=method,
        profile=profile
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
    profile = clean_profile(request.form.get("profile"))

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
        method=method,
        profile=profile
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

    profile = clean_profile(request.args.get("profile"), default=None)

    docs = [
        doc for doc in col.find(_report_owner_query(user_id))
        if _profile_matches(doc, profile)
    ]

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
    docs.sort(key=_sort_key, reverse=True)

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

    profile = clean_profile(request.args.get("profile"), default=None)

    reports = [
        doc for doc in get_db().reports.find(_report_owner_query(user_id))
        if _profile_matches(doc, profile)
    ]

    reports.sort(key=_sort_key)

    points = []

    for doc in reports:
        report_date = _report_date(doc)

        if _is_imported_report(doc):
            for result in _imported_results(doc):
                if result.get("test_key") == key:
                    points.append({
                        "report_id": str(doc["_id"]),
                        "report_title": doc.get("reportName"),
                        "date": iso(report_date),
                        "value": result["value"],
                        "unit": result["unit"],
                        "ref_low": result.get("ref_low"),
                        "ref_high": result.get("ref_high"),
                        "status": result["status"]
                    })
                    break

        else:
            for result in doc.get("results", []):
                if result.get("test_key") == key:
                    points.append({
                        "report_id": str(doc["_id"]),
                        "report_title": doc.get("title"),
                        "date": iso(report_date),
                        "value": result["value"],
                        "unit": result["unit"],
                        "ref_low": result.get("ref_low"),
                        "ref_high": result.get("ref_high"),
                        "status": result["status"]
                    })
                    break

    return jsonify({
        "test_key": key,
        "name": analysis.TESTS[key]["name"],
        "points": points
    })


@bp.get("/trends/available")
@token_required
def trends_available():
    """Which known tests appear in the user's reports, and in how many of them."""

    profile = clean_profile(request.args.get("profile"), default=None)
    counts = {}

    for doc in get_db().reports.find(_report_owner_query(g.current_user["_id"])):
        if not _profile_matches(doc, profile):
            continue
        if _is_imported_report(doc):
            keys = {r.get("test_key") for r in _imported_results(doc)}
        else:
            keys = {r.get("test_key") for r in doc.get("results", [])}
        for key in keys:
            if key in analysis.TESTS:
                counts[key] = counts.get(key, 0) + 1

    tests = [
        {"test_key": k, "name": analysis.TESTS[k]["name"], "category": analysis.TESTS[k]["category"],
         "unit": analysis.TESTS[k]["unit"], "reports": n}
        for k, n in counts.items()
    ]
    tests.sort(key=lambda t: (-t["reports"], t["name"]))
    return jsonify({"tests": tests})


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
    profile = clean_profile(data.get("profile"), default=doc.get("profile", "Self"))

    results, summary = analysis.analyze_items(items, sex)

    get_db().reports.update_one(
        {"_id": doc["_id"]},
        {
            "$set": {
                "results": results,
                "summary": summary,
                "sex": sex,
                "title": title,
                "profile": profile,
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
