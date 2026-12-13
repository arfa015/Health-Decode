"""Reports imported straight into MongoDB (camelCase reports + testResults collections)."""
from datetime import datetime, timezone

from bson import ObjectId

from db import get_db


def _import_report(app, user_id):
    """Insert a report shaped exactly like the records already in Atlas."""
    with app.app_context():
        db = get_db()
        rid = db.reports.insert_one({
            "userId": ObjectId(user_id), "reportName": "Blood Test", "status": "processed",
            "reportDate": datetime(2026, 12, 1, tzinfo=timezone.utc),
            "createdAt": datetime(2026, 12, 1, tzinfo=timezone.utc),
        }).inserted_id
        db.testResults.insert_many([
            {"reportId": rid, "parameter": "Haemoglobin", "value": "11.2", "numericValue": 11.2,
             "unit": "g/dL", "referenceRange": "12-16", "status": "BELOW RANGE"},
            {"reportId": rid, "parameter": "Glucose", "value": "95", "numericValue": 95,
             "unit": "mg/dL", "referenceRange": "70-99", "status": "WITHIN RANGE"},
            {"reportId": rid, "parameter": "LDL", "value": "130", "numericValue": 130,
             "unit": "mg/dL", "referenceRange": "Below 100", "status": "ABOVE RANGE"},
            {"reportId": rid, "parameter": "Mystery marker", "value": "7", "numericValue": 7,
             "unit": "U", "referenceRange": "see lab", "status": "ABOVE RANGE"},
        ])
        return str(rid)


def test_imported_report_uses_app_statuses_ranges_and_glossary(app, client, auth):
    headers, data = auth
    rid = _import_report(app, data["user"]["id"])

    listed = client.get("/api/reports", headers=headers).get_json()["reports"]
    summary = next(r for r in listed if r["id"] == rid)["summary"]
    assert summary["total"] == 4 and summary["low"] == 1 and summary["high"] == 2
    assert summary["normal"] == 1 and summary["needs_review"] == 3

    report = client.get(f"/api/reports/{rid}", headers=headers).get_json()["report"]
    by_name = {r["name"]: r for r in report["results"]}
    hb = by_name["Haemoglobin"]
    assert hb["test_key"] == "hemoglobin" and hb["status"] == "low"
    assert (hb["ref_low"], hb["ref_high"], hb["ref_source"]) == (12, 16, "report")
    assert hb["explanation"]
    assert by_name["LDL cholesterol"]["ref_high"] == 100 and by_name["LDL cholesterol"]["status"] == "high"
    # No range we can read and no glossary entry: fall back to the lab's own flag.
    assert by_name["Mystery marker"]["status"] == "high"

    trend = client.get("/api/reports/trends?test=hb", headers=headers).get_json()
    assert [(p["value"], p["status"], p["ref_low"]) for p in trend["points"]] == [(11.2, "low", 12)]
    available = client.get("/api/reports/trends/available", headers=headers).get_json()["tests"]
    assert "hemoglobin" in {t["test_key"] for t in available}
