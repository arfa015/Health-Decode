import io
import shutil
import time

import jwt
import pytest

from tests.conftest import (SAMPLE_LINES, make_image, make_scanned_pdf, make_text_pdf, register_and_login)

needs_tesseract = pytest.mark.skipif(shutil.which("tesseract") is None, reason="Tesseract OCR is not installed")


def upload(client, headers, data, name, path="/api/reports/upload", **form):
    body = {"file": (io.BytesIO(data), name), **form}
    return client.post(path, data=body, headers=headers, content_type="multipart/form-data")


# ======================= auth =======================
def test_health_endpoint(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.get_json()["database"] == "connected"


def test_register_stores_hashed_password_and_role(client, app):
    r = client.post("/api/auth/register", json={"name": "Asha Rao", "email": "Asha@Example.com", "password": "Secret123"})
    assert r.status_code == 201
    body = r.get_json()["user"]
    assert body["role"] == "patient" and body["email"] == "asha@example.com" and "password" not in str(body).lower()
    doc = app.extensions["mongo_db"].users.find_one({"email": "asha@example.com"})
    assert str(doc["_id"]) == body["id"]
    assert doc["passwordHash"] and "Secret123" not in doc["passwordHash"]


def test_register_cannot_choose_admin_role(client, app):
    client.post("/api/auth/register", json={"name": "Eve Adams", "email": "e@example.com", "password": "Secret123", "role": "admin"})
    assert app.extensions["mongo_db"].users.find_one({"email": "e@example.com"})["role"] == "patient"


@pytest.mark.parametrize("payload", [
    {"name": "A", "email": "a@example.com", "password": "Secret123"},
    {"name": "Asha", "email": "not-an-email", "password": "Secret123"},
    {"name": "Asha", "email": "a@example.com", "password": "short1"},
    {"name": "Asha", "email": "a@example.com", "password": "onlyletters"},
])
def test_register_validation(client, payload):
    r = client.post("/api/auth/register", json=payload)
    assert r.status_code == 400 and r.get_json()["error"]["code"] == "validation_error"


def test_duplicate_email(client):
    register_and_login(client)
    r = client.post("/api/auth/register", json={"name": "Other", "email": "ASHA@example.com", "password": "Secret123"})
    assert r.status_code == 409


def test_login_returns_correct_user_and_one_hour_token(client, app):
    data = register_and_login(client)
    payload = jwt.decode(data["token"], "x" * 40, algorithms=["HS256"])
    assert payload["sub"] == data["user"]["id"] and payload["role"] == "patient"
    assert payload["exp"] - payload["iat"] == 3600 and data["expires_in"] == 3600


def test_login_wrong_password_and_unknown_email_same_error(client):
    register_and_login(client)
    a = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Wrong1234"})
    b = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "Wrong1234"})
    assert a.status_code == b.status_code == 401 and a.get_json() == b.get_json()


def test_protected_route_requires_token(client):
    r = client.get("/api/auth/me")
    assert r.status_code == 401 and r.get_json()["error"]["code"] == "token_missing"
    r = client.get("/api/auth/me", headers={"Authorization": "Bearer garbage"})
    assert r.get_json()["error"]["code"] == "token_invalid"


def test_me_returns_logged_in_user(client, auth):
    headers, data = auth
    assert client.get("/api/auth/me", headers=headers).get_json()["user"]["id"] == data["user"]["id"]


def test_expired_token_rejected(client, auth):
    _, data = auth
    old = jwt.encode({"sub": data["user"]["id"], "role": "user", "jti": "abc", "iat": int(time.time()) - 7200,
                      "exp": int(time.time()) - 3600}, "x" * 40, algorithm="HS256")
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {old}"})
    assert r.status_code == 401 and r.get_json()["error"]["code"] == "token_expired"


def test_token_signed_with_wrong_secret_rejected(client, auth):
    _, data = auth
    forged = jwt.encode({"sub": data["user"]["id"], "role": "admin", "jti": "z", "iat": int(time.time()),
                         "exp": int(time.time()) + 3600}, "y" * 40, algorithm="HS256")
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"})
    assert r.status_code == 401


def test_logout_revokes_token(client, auth):
    headers, _ = auth
    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    r = client.get("/api/auth/me", headers=headers)
    assert r.status_code == 401 and r.get_json()["error"]["code"] == "token_revoked"


def test_admin_route_blocks_normal_user_and_allows_admin(client, auth, app):
    headers, data = auth
    assert client.get("/api/admin/users", headers=headers).status_code == 403
    from bson import ObjectId
    app.extensions["mongo_db"].users.update_one({"_id": ObjectId(data["user"]["id"])}, {"$set": {"role": "admin"}})
    assert client.get("/api/admin/users", headers=headers).status_code == 200


def test_update_profile_and_change_password(client, auth):
    headers, _ = auth
    r = client.patch("/api/auth/me", json={"name": "Asha M"}, headers=headers)
    assert r.get_json()["user"]["name"] == "Asha M"
    assert client.post("/api/auth/change-password", json={"current_password": "Secret123", "new_password": "NewSecret456"}, headers=headers).status_code == 200
    assert client.post("/api/auth/login", json={"email": "asha@example.com", "password": "NewSecret456"}).status_code == 200


def test_delete_account_removes_reports(client, auth, app):
    headers, _ = auth
    client.post("/api/reports", json={"items": [{"name": "Hemoglobin", "value": 13, "unit": "g/dL"}]}, headers=headers)
    assert client.delete("/api/auth/me", json={"password": "Wrong1234"}, headers=headers).status_code == 401
    assert client.delete("/api/auth/me", json={"password": "Secret123"}, headers=headers).status_code == 200
    db = app.extensions["mongo_db"]
    assert db.users.count_documents({}) == 0 and db.reports.count_documents({}) == 0


# ======================= upload & extraction =======================
def test_upload_text_pdf(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_text_pdf(), "panel.pdf")
    assert r.status_code == 201, r.get_json()
    rep = r.get_json()["report"]
    assert rep["extraction_method"] == "pdf_text"
    by_key = {x["test_key"]: x for x in rep["results"]}
    assert by_key["hemoglobin"]["status"] == "low" and by_key["hemoglobin"]["ref_source"] == "report"
    assert by_key["glucose"]["status"] == "normal"
    assert by_key["platelets"]["value"] == 250000 and by_key["platelets"]["status"] == "normal"
    assert by_key["cholesterol"]["status"] == "high"
    assert rep["summary"] == {"total": 4, "normal": 2, "low": 1, "high": 1, "unknown": 0, "needs_review": 2}
    assert "not a medical diagnosis" in rep["disclaimer"].lower()


@needs_tesseract
@pytest.mark.parametrize("fmt,name", [("PNG", "scan.png"), ("JPEG", "scan.jpg")])
def test_upload_image_uses_ocr(client, auth, fmt, name):
    headers, _ = auth
    r = upload(client, headers, make_image(fmt=fmt), name)
    assert r.status_code == 201, r.get_json()
    rep = r.get_json()["report"]
    assert rep["extraction_method"] == "ocr"
    keys = {x["test_key"] for x in rep["results"]}
    assert {"hemoglobin", "glucose", "platelets", "cholesterol"} <= keys


@needs_tesseract
def test_upload_scanned_pdf_falls_back_to_ocr(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_scanned_pdf(), "scanned.pdf")
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["report"]["extraction_method"] == "ocr"


def test_extract_then_review_then_save(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_text_pdf(), "panel.pdf", path="/api/reports/extract")
    assert r.status_code == 200
    items = r.get_json()["items"]
    assert client.get("/api/reports", headers=headers).get_json()["total"] == 0  # nothing saved yet
    items[0]["value"] = 13.1  # user corrects a value
    r = client.post("/api/reports", json={"items": items, "source": "upload", "file_name": "panel.pdf"}, headers=headers)
    assert r.status_code == 201
    assert r.get_json()["report"]["results"][0]["status"] == "normal"


@pytest.mark.parametrize("data,name,status,code", [
    (b"just text", "notes.txt", 415, "unsupported_file_type"),
    (b"MZ\x90\x00 this is an exe", "virus.pdf", 415, "file_content_mismatch"),
    (make_image(), "photo.pdf", 415, "file_content_mismatch"),
    (b"", "empty.pdf", 400, "empty_file"),
    (b"%PDF-1.4 broken broken", "broken.pdf", 422, "pdf_unreadable"),
])
def test_bad_uploads_rejected(client, auth, data, name, status, code):
    headers, _ = auth
    r = upload(client, headers, data, name)
    assert r.status_code == status and r.get_json()["error"]["code"] == code


def test_upload_without_file_and_too_big(client, auth):
    headers, _ = auth
    r = client.post("/api/reports/upload", data={}, headers=headers, content_type="multipart/form-data")
    assert r.get_json()["error"]["code"] == "file_required"
    big = b"%PDF-" + b"0" * (11 * 1024 * 1024)
    r = upload(client, headers, big, "big.pdf")
    assert r.status_code == 413 and r.get_json()["error"]["code"] == "file_too_large"


def test_pdf_without_known_tests(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_text_pdf(["Hello world this is a letter", "Nothing medical in here at all"]), "x.pdf")
    assert r.status_code == 422 and r.get_json()["error"]["code"] == "no_tests_found"


def test_upload_requires_login(client):
    r = upload(client, {}, make_text_pdf(), "panel.pdf")
    assert r.status_code == 401


# ======================= manual entry & analysis =======================
def test_manual_entry_defaults_and_sex(client, auth):
    headers, _ = auth
    items = [{"name": "Hb", "value": 12.5, "unit": "g/dL"}, {"name": "Platelets", "value": 2.5, "unit": "lakhs/cumm"},
             {"name": "Glucose", "value": 5.0, "unit": "mmol/L"}, {"name": "Mystery test", "value": 5}]
    r = client.post("/api/reports", json={"items": items, "sex": "male"}, headers=headers)
    res = {x["name"]: x for x in r.get_json()["report"]["results"]}
    assert res["Haemoglobin"]["status"] == "low" and res["Haemoglobin"]["ref_source"] == "default"  # male range 13-17
    r2 = client.post("/api/reports", json={"items": items[:1], "sex": "female"}, headers=headers)
    assert r2.get_json()["report"]["results"][0]["status"] == "normal"                               # female range 12-15.5
    assert res["Platelet count"]["status"] == "normal"                                                # lakhs converted
    assert res["Glucose (fasting)"]["status"] == "normal"                                             # mmol/L converted
    assert res["Mystery test"]["status"] == "unknown"


@pytest.mark.parametrize("items", [
    [], "nope", [{"name": "", "value": 1}], [{"name": "Hb", "value": "abc"}],
    [{"name": "Hb", "value": 1, "ref_low": 5, "ref_high": 2}], [{"name": "Hb", "value": float("inf")}],
])
def test_manual_entry_validation(client, auth, items):
    headers, _ = auth
    assert client.post("/api/reports", json={"items": items}, headers=headers).status_code == 400


# ======================= history & access control =======================
def test_history_view_update_delete(client, auth):
    headers, _ = auth
    rid = client.post("/api/reports", json={"title": "March", "items": [{"name": "Hemoglobin", "value": 10, "unit": "g/dL"}]}, headers=headers).get_json()["report"]["id"]
    client.post("/api/reports", json={"title": "June", "items": [{"name": "Hemoglobin", "value": 13, "unit": "g/dL"}]}, headers=headers)
    lst = client.get("/api/reports", headers=headers).get_json()
    assert lst["total"] == 2 and "results" not in lst["reports"][0] and lst["reports"][0]["title"] == "June"
    assert client.get("/api/reports?search=march", headers=headers).get_json()["total"] == 1
    assert client.get(f"/api/reports/{rid}", headers=headers).get_json()["report"]["results"][0]["status"] == "low"
    r = client.put(f"/api/reports/{rid}", json={"items": [{"name": "Hemoglobin", "value": 14, "unit": "g/dL"}]}, headers=headers)
    assert r.get_json()["report"]["results"][0]["status"] == "normal"
    t = client.get("/api/reports/trends?test=hemoglobin", headers=headers).get_json()
    assert [p["value"] for p in t["points"]] == [14, 13]
    assert client.delete(f"/api/reports/{rid}", headers=headers).status_code == 200
    assert client.get(f"/api/reports/{rid}", headers=headers).status_code == 404


def test_users_cannot_see_each_others_reports(client, auth):
    headers_a, _ = auth
    rid = client.post("/api/reports", json={"items": [{"name": "Hemoglobin", "value": 10, "unit": "g/dL"}]}, headers=headers_a).get_json()["report"]["id"]
    other = register_and_login(client, email="ravi@example.com", name="Ravi K")
    headers_b = {"Authorization": f"Bearer {other['token']}"}
    assert client.get(f"/api/reports/{rid}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/reports/{rid}", headers=headers_b).status_code == 404
    assert client.put(f"/api/reports/{rid}", json={"items": [{"name": "Hb", "value": 1}]}, headers=headers_b).status_code == 404
    assert client.get("/api/reports", headers=headers_b).get_json()["total"] == 0
    assert client.get("/api/reports/not-an-id", headers=headers_b).status_code == 404


def test_glossary_is_public_and_errors_are_json(client):
    g = client.get("/api/glossary").get_json()
    assert len(g["tests"]) > 20 and "disclaimer" in g
    r = client.get("/api/nope")
    assert r.status_code == 404 and r.get_json()["error"]["code"] == "not_found"
    r = client.post("/api/auth/login", data="not json", content_type="text/plain")
    assert r.status_code == 400 and r.get_json()["error"]["code"] == "invalid_json"
