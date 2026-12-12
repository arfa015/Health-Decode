"""Manual report creation, listing, retrieval, update, delete and trends."""
import time
from datetime import datetime

import pytest

from api_tests.helpers import error_code, hb_item, make_report, new_user


def _ts(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


# ============================== create (POST /api/reports)
@pytest.mark.case("T064")
def test_create_manual_report(client, auth):
    headers, _ = auth
    items = [{"name": "Hemoglobin", "value": 10, "unit": "g/dL"},
             {"name": "Glucose", "value": 90, "unit": "mg/dL"},
             {"name": "Total Cholesterol", "value": 250, "unit": "mg/dL"}]
    r = client.post("/api/reports", json={"title": "March", "items": items}, headers=headers)
    assert r.status_code == 201, r.get_json()
    rep = r.get_json()["report"]
    assert rep["title"] == "March" and rep["source"] == "manual" and rep["extraction_method"] == "manual"
    status = {x["test_key"]: x["status"] for x in rep["results"]}
    assert status == {"hemoglobin": "low", "glucose": "normal", "cholesterol": "high"}
    assert rep["summary"] == {"total": 3, "normal": 1, "low": 1, "high": 1, "unknown": 0, "needs_review": 2}
    assert "not a medical diagnosis" in rep["disclaimer"].lower()
    assert rep["id"] and rep["created_at"].endswith("Z")
    default_title = client.post("/api/reports", json={"items": items[:1]}, headers=headers).get_json()["report"]["title"]
    assert default_title == "Manual entry"


@pytest.mark.case("T065")
def test_create_uses_sex_specific_ranges(client, auth):
    headers, _ = auth
    male = client.post("/api/reports", json={"items": [hb_item(12.5)], "sex": "male"}, headers=headers).get_json()["report"]
    female = client.post("/api/reports", json={"items": [hb_item(12.5)], "sex": "female"}, headers=headers).get_json()["report"]
    assert male["results"][0]["status"] == "low" and male["sex"] == "male"
    assert female["results"][0]["status"] == "normal" and female["sex"] == "female"
    assert male["results"][0]["ref_source"] == "default"


@pytest.mark.case("T066")
def test_create_converts_units(client, auth):
    headers, _ = auth
    items = [{"name": "Platelets", "value": 2.5, "unit": "lakhs/cumm"},
             {"name": "Glucose", "value": 5.0, "unit": "mmol/L"}]
    rep = client.post("/api/reports", json={"items": items}, headers=headers).get_json()["report"]
    by_key = {x["test_key"]: x for x in rep["results"]}
    assert by_key["platelets"]["status"] == "normal" and by_key["glucose"]["status"] == "normal"
    # a value that is only normal AFTER conversion proves the conversion happened
    bad = client.post("/api/reports", json={"items": [{"name": "Platelets", "value": 0.5, "unit": "lakhs/cumm"}]}, headers=headers)
    assert bad.get_json()["report"]["results"][0]["status"] == "low"


@pytest.mark.case("T067")
def test_create_unknown_test_name(client, auth):
    headers, _ = auth
    rep = client.post("/api/reports", json={"items": [{"name": "Mystery test", "value": 5}]}, headers=headers).get_json()["report"]
    res = rep["results"][0]
    assert res["status"] == "unknown" and res["test_key"] is None and res["name"] == "Mystery test"
    assert rep["summary"]["unknown"] == 1
    custom = client.post("/api/reports", json={"items": [{"name": "Mystery test", "value": 5, "ref_low": 1, "ref_high": 4}]},
                         headers=headers).get_json()["report"]
    assert custom["results"][0]["status"] == "high" and custom["results"][0]["ref_source"] == "report"


@pytest.mark.case("T068")
def test_create_empty_or_missing_items(client, auth):
    headers, _ = auth
    for body in ({"items": []}, {"items": "nope"}, {"items": None}, {}, {"items": [1, 2]}, {"items": [{"value": 5}]}):
        r = client.post("/api/reports", json=body, headers=headers)
        assert r.status_code == 400 and error_code(r) == "validation_error", body


@pytest.mark.case("T069")
def test_create_too_many_items(client, auth):
    headers, _ = auth
    r = client.post("/api/reports", json={"items": [hb_item()] * 101}, headers=headers)
    assert r.status_code == 400 and error_code(r) == "validation_error"
    ok = client.post("/api/reports", json={"items": [hb_item()] * 100}, headers=headers)
    assert ok.status_code == 201                              # boundary: exactly 100 allowed


@pytest.mark.case("T070")
def test_create_bad_values(client, auth):
    headers, _ = auth
    for value in ("abc", float("inf"), float("nan"), True, None, [1], 1e12):
        r = client.post("/api/reports", json={"items": [{"name": "Hb", "value": value}]}, headers=headers)
        assert r.status_code == 400 and error_code(r) == "validation_error", f"value={value!r}"
    r = client.post("/api/reports", json={"items": [{"name": "Hb", "value": 1, "unit": "x" * 26}]}, headers=headers)
    assert r.status_code == 400 and error_code(r) == "validation_error"


@pytest.mark.case("T071")
def test_create_reference_range_reversed(client, auth):
    headers, _ = auth
    r = client.post("/api/reports", json={"items": [{"name": "Hb", "value": 1, "ref_low": 5, "ref_high": 2}]}, headers=headers)
    assert r.status_code == 400 and error_code(r) == "validation_error"


@pytest.mark.case("T072")
def test_create_title_too_long(client, auth):
    headers, _ = auth
    r = client.post("/api/reports", json={"title": "t" * 121, "items": [hb_item()]}, headers=headers)
    assert r.status_code == 400 and error_code(r) == "validation_error"
    ok = client.post("/api/reports", json={"title": "t" * 120, "items": [hb_item()]}, headers=headers)
    assert ok.status_code == 201


@pytest.mark.case("T073")
def test_create_requires_token(client):
    r = client.post("/api/reports", json={"items": [hb_item()]})
    assert r.status_code == 401 and error_code(r) == "token_missing"


# ============================== list (GET /api/reports)
@pytest.mark.case("T074")
def test_list_newest_first_without_results(client, auth):
    headers, _ = auth
    for title in ("March", "June", "September"):
        make_report(client, headers, title)
    r = client.get("/api/reports", headers=headers)
    assert r.status_code == 200
    body = r.get_json()
    assert body["total"] == 3 and [x["title"] for x in body["reports"]] == ["September", "June", "March"]
    assert all("results" not in x and "disclaimer" not in x for x in body["reports"])
    assert all("summary" in x for x in body["reports"])


@pytest.mark.case("T075")
def test_list_pagination(client, auth):
    headers, _ = auth
    for n in range(1, 6):
        make_report(client, headers, f"R{n}")
    page2 = client.get("/api/reports?page=2&limit=2", headers=headers).get_json()
    assert page2["page"] == 2 and page2["limit"] == 2 and page2["total"] == 5
    assert [x["title"] for x in page2["reports"]] == ["R3", "R2"]
    last = client.get("/api/reports?page=3&limit=2", headers=headers).get_json()
    assert [x["title"] for x in last["reports"]] == ["R1"]
    beyond = client.get("/api/reports?page=9&limit=2", headers=headers).get_json()
    assert beyond["reports"] == [] and beyond["total"] == 5


@pytest.mark.case("T076")
def test_list_search(client, auth):
    headers, _ = auth
    for title in ("March checkup", "June checkup", "Annual panel"):
        make_report(client, headers, title)
    assert client.get("/api/reports?search=march", headers=headers).get_json()["total"] == 1
    assert client.get("/api/reports?search=CHECKUP", headers=headers).get_json()["total"] == 2
    assert client.get("/api/reports?search=nomatch", headers=headers).get_json()["total"] == 0


@pytest.mark.case("T077")
def test_list_search_with_regex_characters(client, auth):
    headers, _ = auth
    make_report(client, headers, "a.b")
    make_report(client, headers, "axb")
    assert client.get("/api/reports?search=a.b", headers=headers).get_json()["total"] == 1   # '.' is literal
    for term in ("(", ".*", "[", "\\", "a{2"):
        r = client.get("/api/reports", query_string={"search": term}, headers=headers)
        assert r.status_code == 200, term
    assert client.get("/api/reports", query_string={"search": ".*"}, headers=headers).get_json()["total"] == 0


@pytest.mark.case("T078")
def test_list_non_numeric_paging(client, auth):
    headers, _ = auth
    for qs in ("page=abc", "limit=abc", "page=1.5", "limit="):
        r = client.get(f"/api/reports?{qs}", headers=headers)
        assert r.status_code == 400 and error_code(r) == "validation_error", qs


@pytest.mark.case("T079")
def test_list_limit_clamped(client, auth):
    headers, _ = auth
    make_report(client, headers, "One")
    assert client.get("/api/reports?limit=0", headers=headers).get_json()["limit"] == 1
    assert client.get("/api/reports?limit=-5", headers=headers).get_json()["limit"] == 1
    assert client.get("/api/reports?limit=999", headers=headers).get_json()["limit"] == 50
    assert client.get("/api/reports?page=0", headers=headers).get_json()["page"] == 1


@pytest.mark.case("T080")
def test_list_requires_token(client):
    r = client.get("/api/reports")
    assert r.status_code == 401 and error_code(r) == "token_missing"


# ============================== get / update / delete by id
@pytest.mark.case("T081")
def test_get_own_report(client, auth):
    headers, _ = auth
    rid = make_report(client, headers, "March")["id"]
    r = client.get(f"/api/reports/{rid}", headers=headers)
    assert r.status_code == 200
    rep = r.get_json()["report"]
    assert rep["id"] == rid and rep["title"] == "March" and rep["results"] and "disclaimer" in rep


@pytest.mark.case("T082")
def test_get_invalid_id(client, auth):
    headers, _ = auth
    for rid in ("not-an-id", "123", "0" * 24, "zzzzzzzzzzzzzzzzzzzzzzzz"):
        r = client.get(f"/api/reports/{rid}", headers=headers)
        assert r.status_code == 404 and error_code(r) == "report_not_found", rid


@pytest.mark.case("T083")
def test_get_other_users_report(client, auth, other_auth):
    headers_a, _ = auth
    headers_b, _ = other_auth
    rid = make_report(client, headers_a, "Private")["id"]
    r = client.get(f"/api/reports/{rid}", headers=headers_b)
    assert r.status_code == 404 and error_code(r) == "report_not_found"


@pytest.mark.case("T084")
def test_update_report(client, auth):
    headers, _ = auth
    created = make_report(client, headers, "Old title", items=[hb_item(10)])
    # compare with the STORED copy: the POST response has microseconds, the database keeps milliseconds
    rep = client.get(f"/api/reports/{created['id']}", headers=headers).get_json()["report"]
    assert rep["results"][0]["status"] == "low"
    time.sleep(0.05)
    r = client.put(f"/api/reports/{rep['id']}", json={"title": "New title", "items": [hb_item(14)], "sex": "male"}, headers=headers)
    assert r.status_code == 200, r.get_json()
    new = r.get_json()["report"]
    assert new["title"] == "New title" and new["sex"] == "male"
    assert new["results"][0]["value"] == 14 and new["results"][0]["status"] == "normal"
    assert new["summary"]["normal"] == 1 and new["summary"]["low"] == 0
    assert _ts(new["updated_at"]) > _ts(rep["updated_at"]) and new["created_at"] == rep["created_at"]
    assert client.get(f"/api/reports/{rep['id']}", headers=headers).get_json()["report"]["title"] == "New title"


@pytest.mark.case("T085")
def test_update_invalid_items(client, auth):
    headers, _ = auth
    rep = make_report(client, headers, "Keep me", items=[hb_item(10)])
    for body in ({}, {"items": []}, {"items": [{"name": "Hb", "value": "abc"}]}, {"items": [hb_item()], "sex": "other"},
                 {"items": [hb_item()], "title": "t" * 121}):
        r = client.put(f"/api/reports/{rep['id']}", json=body, headers=headers)
        assert r.status_code == 400 and error_code(r) == "validation_error", body
    unchanged = client.get(f"/api/reports/{rep['id']}", headers=headers).get_json()["report"]
    assert unchanged["title"] == "Keep me" and unchanged["results"][0]["value"] == 10


@pytest.mark.case("T086")
def test_update_other_users_report(client, auth, other_auth):
    headers_a, _ = auth
    headers_b, _ = other_auth
    rid = make_report(client, headers_a, "Private", items=[hb_item(10)])["id"]
    r = client.put(f"/api/reports/{rid}", json={"items": [hb_item(99)]}, headers=headers_b)
    assert r.status_code == 404 and error_code(r) == "report_not_found"
    assert client.get(f"/api/reports/{rid}", headers=headers_a).get_json()["report"]["results"][0]["value"] == 10


@pytest.mark.case("T087")
def test_delete_own_report(client, auth):
    headers, _ = auth
    rid = make_report(client, headers, "Gone")["id"]
    r = client.delete(f"/api/reports/{rid}", headers=headers)
    assert r.status_code == 200 and r.get_json()["message"] == "Report deleted."
    assert client.get(f"/api/reports/{rid}", headers=headers).status_code == 404
    assert client.get("/api/reports", headers=headers).get_json()["total"] == 0
    assert client.delete(f"/api/reports/{rid}", headers=headers).status_code == 404     # already gone


@pytest.mark.case("T088")
def test_delete_other_users_report(client, auth, other_auth):
    headers_a, _ = auth
    headers_b, _ = other_auth
    rid = make_report(client, headers_a, "Private")["id"]
    r = client.delete(f"/api/reports/{rid}", headers=headers_b)
    assert r.status_code == 404 and error_code(r) == "report_not_found"
    assert client.get(f"/api/reports/{rid}", headers=headers_a).status_code == 200


@pytest.mark.case("T089")
def test_delete_invalid_id(client, auth):
    headers, _ = auth
    for rid in ("not-an-id", "0" * 24):
        r = client.delete(f"/api/reports/{rid}", headers=headers)
        assert r.status_code == 404 and error_code(r) == "report_not_found", rid


# ============================== trends
@pytest.mark.case("T090")
def test_trends_oldest_first(client, auth):
    headers, _ = auth
    ids = [make_report(client, headers, f"R{v}", items=[hb_item(v)])["id"] for v in (10, 11, 13)]
    r = client.get("/api/reports/trends?test=hemoglobin", headers=headers)
    assert r.status_code == 200
    body = r.get_json()
    assert body["test_key"] == "hemoglobin" and body["name"] == "Haemoglobin"
    assert [p["value"] for p in body["points"]] == [10, 11, 13]
    assert [p["report_id"] for p in body["points"]] == ids
    assert [p["status"] for p in body["points"]] == ["low", "low", "normal"]
    assert all(p["unit"] == "g/dL" and p["date"].endswith("Z") for p in body["points"])


@pytest.mark.case("T091")
def test_trends_accepts_alias(client, auth):
    headers, _ = auth
    make_report(client, headers, "R", items=[hb_item(12.5)])
    for alias in ("Hb", "hb", "HGB", "Haemoglobin"):
        r = client.get("/api/reports/trends", query_string={"test": alias}, headers=headers)
        assert r.status_code == 200 and r.get_json()["test_key"] == "hemoglobin", alias
        assert len(r.get_json()["points"]) == 1


@pytest.mark.case("T092")
def test_trends_missing_test_parameter(client, auth):
    headers, _ = auth
    for qs in ("", "?test=", "?test=%20%20"):
        r = client.get(f"/api/reports/trends{qs}", headers=headers)
        assert r.status_code == 400 and error_code(r) == "validation_error", qs


@pytest.mark.case("T093")
def test_trends_unknown_test(client, auth):
    headers, _ = auth
    r = client.get("/api/reports/trends?test=zzzunknown", headers=headers)
    assert r.status_code == 404 and error_code(r) == "unknown_test"


@pytest.mark.case("T094")
def test_trends_known_test_without_data(client, auth):
    headers, _ = auth
    make_report(client, headers, "R", items=[hb_item(12.5)])
    r = client.get("/api/reports/trends?test=ferritin", headers=headers)
    assert r.status_code == 200
    assert r.get_json()["points"] == [] and r.get_json()["test_key"] == "ferritin"


@pytest.mark.case("T095")
def test_trends_only_callers_reports(client, auth, other_auth):
    headers_a, _ = auth
    headers_b, _ = other_auth
    rid_a = make_report(client, headers_a, "A", items=[hb_item(10)])["id"]
    make_report(client, headers_b, "B", items=[hb_item(15)])
    a = client.get("/api/reports/trends?test=hemoglobin", headers=headers_a).get_json()
    b = client.get("/api/reports/trends?test=hemoglobin", headers=headers_b).get_json()
    assert [p["value"] for p in a["points"]] == [10] and a["points"][0]["report_id"] == rid_a
    assert [p["value"] for p in b["points"]] == [15] and all(p["report_id"] != rid_a for p in b["points"])
