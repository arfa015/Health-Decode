"""Registration, login, JWT guard, logout, profile, password and account deletion."""
import time

import jwt
import pytest
from bson import ObjectId

from api_tests.helpers import (TEST_SECRET, WRONG_SECRET, bearer, error_code, forge_token, login, make_report,
                               new_user, register)

GOOD = {"name": "Asha Rao", "email": "asha@example.com", "password": "Secret123"}


# ============================== registration
@pytest.mark.case("T006")
def test_register_valid(client):
    r = client.post("/api/auth/register", json={**GOOD, "email": "Asha@Example.COM"})
    assert r.status_code == 201
    user = r.get_json()["user"]
    assert user["email"] == "asha@example.com" and user["role"] == "user" and user["name"] == "Asha Rao"
    assert user["id"] and "password" not in " ".join(user.keys()).lower()


@pytest.mark.case("T007")
def test_register_hashes_password(client, db):
    client.post("/api/auth/register", json=GOOD)
    doc = db.users.find_one({"email": "asha@example.com"})
    assert doc["password_hash"].startswith("$2") and "Secret123" not in doc["password_hash"]


@pytest.mark.case("T008")
def test_register_cannot_choose_admin(client, db):
    r = client.post("/api/auth/register", json={**GOOD, "role": "admin", "is_admin": True})
    assert r.status_code == 201
    assert db.users.find_one({"email": "asha@example.com"})["role"] == "user"


@pytest.mark.case("T009")
def test_register_bad_names(client):
    for name in ("", "A", "   ", None):
        r = client.post("/api/auth/register", json={**GOOD, "name": name})
        assert r.status_code == 400 and error_code(r) == "validation_error", f"name={name!r}"
    r = client.post("/api/auth/register", json={"email": GOOD["email"], "password": GOOD["password"]})
    assert r.status_code == 400 and error_code(r) == "validation_error"


@pytest.mark.case("T010")
def test_register_bad_emails(client):
    for email in ("not-an-email", "a@b", "", "@example.com", None, 123):
        r = client.post("/api/auth/register", json={**GOOD, "email": email})
        assert r.status_code == 400 and error_code(r) == "validation_error", f"email={email!r}"


@pytest.mark.case("T011")
def test_register_weak_passwords(client):
    for pw in ("short1", "onlyletters", "12345678", "a1" + "b" * 80, "", None):
        r = client.post("/api/auth/register", json={**GOOD, "password": pw})
        assert r.status_code == 400 and error_code(r) == "validation_error", f"password={pw!r}"


@pytest.mark.case("T012")
def test_register_confirm_password_mismatch(client):
    r = client.post("/api/auth/register", json={**GOOD, "confirm_password": "Different123"})
    assert r.status_code == 400 and error_code(r) == "validation_error"
    ok = client.post("/api/auth/register", json={**GOOD, "confirm_password": GOOD["password"]})
    assert ok.status_code == 201


@pytest.mark.case("T013")
def test_register_duplicate_email(client):
    assert client.post("/api/auth/register", json=GOOD).status_code == 201
    r = client.post("/api/auth/register", json={**GOOD, "name": "Someone Else", "email": "ASHA@EXAMPLE.COM"})
    assert r.status_code == 409 and error_code(r) == "email_exists"


@pytest.mark.case("T014")
def test_register_non_json_body(client):
    r = client.post("/api/auth/register", data="name=Asha", content_type="text/plain")
    assert r.status_code == 400 and error_code(r) == "invalid_json"
    r = client.post("/api/auth/register", data="[1,2,3]", content_type="application/json")
    assert r.status_code == 400 and error_code(r) == "invalid_json"


# ============================== login
@pytest.mark.case("T015")
def test_login_success_and_token_claims(client):
    user = register(client)
    r = client.post("/api/auth/login", json={"email": "ASHA@example.com", "password": "Secret123"})
    assert r.status_code == 200
    body = r.get_json()
    assert body["token_type"] == "Bearer" and body["expires_in"] == 3600
    assert body["user"]["id"] == user["id"] and "password" not in str(body["user"]).lower()
    claims = jwt.decode(body["token"], TEST_SECRET, algorithms=["HS256"])
    for key in ("sub", "role", "jti", "iat", "exp"):
        assert key in claims
    assert claims["sub"] == user["id"] and claims["role"] == "user" and claims["exp"] - claims["iat"] == 3600


@pytest.mark.case("T016")
def test_login_wrong_password(client):
    register(client)
    r = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Wrong1234"})
    assert r.status_code == 401 and error_code(r) == "invalid_credentials"


@pytest.mark.case("T017")
def test_login_unknown_email_same_error_as_wrong_password(client):
    register(client)
    wrong = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Wrong1234"})
    unknown = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "Wrong1234"})
    assert unknown.status_code == 401 and unknown.get_json() == wrong.get_json()


@pytest.mark.case("T018")
def test_login_missing_password(client):
    register(client)
    for body in ({"email": "asha@example.com"}, {"email": "asha@example.com", "password": ""},
                 {"email": "asha@example.com", "password": 12345678}):
        r = client.post("/api/auth/login", json=body)
        assert r.status_code == 400 and error_code(r) == "validation_error", body


@pytest.mark.case("T019")
def test_login_invalid_email(client):
    for email in ("not-an-email", "", None):
        r = client.post("/api/auth/login", json={"email": email, "password": "Secret123"})
        assert r.status_code == 400 and error_code(r) == "validation_error", email


@pytest.mark.case("T020")
def test_login_inactive_account(client, db):
    register(client)
    db.users.update_one({"email": "asha@example.com"}, {"$set": {"is_active": False}})
    r = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Secret123"})
    assert r.status_code == 401 and error_code(r) == "invalid_credentials"


# ============================== JWT guard (exercised through GET /api/auth/me)
@pytest.mark.case("T021")
def test_jwt_valid_token(client, auth):
    headers, data = auth
    r = client.get("/api/auth/me", headers=headers)
    assert r.status_code == 200 and r.get_json()["user"]["id"] == data["user"]["id"]


@pytest.mark.case("T022")
def test_jwt_missing_header(client):
    r = client.get("/api/auth/me")
    assert r.status_code == 401 and error_code(r) == "token_missing"


@pytest.mark.case("T023")
def test_jwt_malformed_header(client, auth):
    _, data = auth
    for value in ("", "Bearer", "Token abc.def.ghi", data["token"], f"Basic {data['token']}",
                  f"Bearer {data['token']} extra"):
        r = client.get("/api/auth/me", headers={"Authorization": value})
        assert r.status_code == 401 and error_code(r) == "token_missing", value[:15]


@pytest.mark.case("T024")
def test_jwt_garbage_token(client):
    for tok in ("garbage", "a.b.c", "eyJhbGciOiJIUzI1NiJ9.e30.invalid"):
        r = client.get("/api/auth/me", headers=bearer(tok))
        assert r.status_code == 401 and error_code(r) == "token_invalid", tok


@pytest.mark.case("T025")
def test_jwt_expired_token(client, auth):
    _, data = auth
    now = int(time.time())
    old = forge_token(data["user"]["id"], iat=now - 7200, exp=now - 3600)
    r = client.get("/api/auth/me", headers=bearer(old))
    assert r.status_code == 401 and error_code(r) == "token_expired"


@pytest.mark.case("T026")
def test_jwt_wrong_secret(client, auth):
    _, data = auth
    forged = forge_token(data["user"]["id"], secret=WRONG_SECRET, role="admin")
    r = client.get("/api/auth/me", headers=bearer(forged))
    assert r.status_code == 401 and error_code(r) == "token_invalid"


@pytest.mark.case("T027")
def test_jwt_alg_none_rejected(client, auth):
    _, data = auth
    unsigned = forge_token(data["user"]["id"], algorithm="none", role="admin")
    r = client.get("/api/auth/me", headers=bearer(unsigned))
    assert r.status_code == 401 and error_code(r) == "token_invalid"


@pytest.mark.case("T028")
def test_jwt_missing_required_claims(client, auth):
    _, data = auth
    for missing in ("jti", "iat", "sub", "exp"):
        tok = forge_token(data["user"]["id"], drop=(missing,))
        r = client.get("/api/auth/me", headers=bearer(tok))
        assert r.status_code == 401 and error_code(r) == "token_invalid", f"claim {missing} missing"


@pytest.mark.case("T029")
def test_jwt_for_deleted_user(client, auth, db):
    headers, data = auth
    db.users.delete_one({"_id": ObjectId(data["user"]["id"])})
    r = client.get("/api/auth/me", headers=headers)
    assert r.status_code == 401 and error_code(r) == "user_not_found"


# ============================== logout
@pytest.mark.case("T030")
def test_logout_success(client, auth):
    headers, _ = auth
    r = client.post("/api/auth/logout", headers=headers)
    assert r.status_code == 200 and r.get_json()["message"] == "Logged out."


@pytest.mark.case("T031")
def test_token_unusable_after_logout(client, auth):
    headers, _ = auth
    client.post("/api/auth/logout", headers=headers)
    r = client.get("/api/auth/me", headers=headers)
    assert r.status_code == 401 and error_code(r) == "token_revoked"


@pytest.mark.case("T032")
def test_second_logout_with_same_token(client, auth):
    headers, _ = auth
    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    r = client.post("/api/auth/logout", headers=headers)
    assert r.status_code == 401 and error_code(r) == "token_revoked"


@pytest.mark.case("T033")
def test_logout_without_token(client):
    r = client.post("/api/auth/logout")
    assert r.status_code == 401 and error_code(r) == "token_missing"


# ============================== profile
@pytest.mark.case("T034")
def test_me_hides_password_hash(client, auth):
    headers, data = auth
    r = client.get("/api/auth/me", headers=headers)
    assert r.status_code == 200
    user = r.get_json()["user"]
    assert set(user) == {"id", "name", "email", "role", "created_at"}
    text = r.get_data(as_text=True)
    assert "password_hash" not in text and "$2b$" not in text and "$2a$" not in text


@pytest.mark.case("T035")
def test_patch_name_only(client, auth):
    headers, data = auth
    r = client.patch("/api/auth/me", json={"name": "  Asha   M  "}, headers=headers)
    assert r.status_code == 200
    assert r.get_json()["user"]["name"] == "Asha M" and r.get_json()["user"]["email"] == "asha@example.com"
    assert client.get("/api/auth/me", headers=headers).get_json()["user"]["name"] == "Asha M"


@pytest.mark.case("T036")
def test_patch_email_only(client, auth):
    headers, _ = auth
    r = client.patch("/api/auth/me", json={"email": "New.Email@Example.com"}, headers=headers)
    assert r.status_code == 200 and r.get_json()["user"]["email"] == "new.email@example.com"
    assert client.post("/api/auth/login", json={"email": "new.email@example.com", "password": "Secret123"}).status_code == 200


@pytest.mark.case("T037")
def test_patch_without_fields(client, auth):
    headers, _ = auth
    for body in ({}, {"unknown": 1}):
        r = client.patch("/api/auth/me", json=body, headers=headers)
        assert r.status_code == 400 and error_code(r) == "validation_error", body


@pytest.mark.case("T038")
def test_patch_invalid_values(client, auth):
    headers, _ = auth
    for body in ({"name": "A"}, {"name": ""}, {"email": "bad"}, {"email": None}, {"name": "x" * 101}):
        r = client.patch("/api/auth/me", json=body, headers=headers)
        assert r.status_code == 400 and error_code(r) == "validation_error", body


@pytest.mark.case("T039")
def test_patch_email_already_taken(client, auth, other_auth):
    headers, _ = auth
    r = client.patch("/api/auth/me", json={"email": "ravi@example.com"}, headers=headers)
    assert r.status_code == 409 and error_code(r) == "email_exists"
    assert client.get("/api/auth/me", headers=headers).get_json()["user"]["email"] == "asha@example.com"


# ============================== change password / delete account
@pytest.mark.case("T040")
def test_change_password(client, auth):
    headers, _ = auth
    r = client.post("/api/auth/change-password", json={"current_password": "Secret123", "new_password": "NewSecret456"}, headers=headers)
    assert r.status_code == 200
    assert client.post("/api/auth/login", json={"email": "asha@example.com", "password": "NewSecret456"}).status_code == 200
    old = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Secret123"})
    assert old.status_code == 401 and error_code(old) == "invalid_credentials"


@pytest.mark.case("T041")
def test_change_password_wrong_current(client, auth):
    headers, _ = auth
    r = client.post("/api/auth/change-password", json={"current_password": "Wrong1234", "new_password": "NewSecret456"}, headers=headers)
    assert r.status_code == 401 and error_code(r) == "invalid_credentials"
    assert client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Secret123"}).status_code == 200


@pytest.mark.case("T042")
def test_change_password_weak_new(client, auth):
    headers, _ = auth
    for pw in ("short1", "onlyletters", "12345678", None):
        r = client.post("/api/auth/change-password", json={"current_password": "Secret123", "new_password": pw}, headers=headers)
        assert r.status_code == 400 and error_code(r) == "validation_error", pw
    assert client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Secret123"}).status_code == 200


@pytest.mark.case("T043")
def test_delete_account(client, auth, db):
    headers, data = auth
    make_report(client, headers, "Mine")
    r = client.delete("/api/auth/me", json={"password": "Secret123"}, headers=headers)
    assert r.status_code == 200
    assert db.users.count_documents({}) == 0 and db.reports.count_documents({}) == 0
    again = client.get("/api/auth/me", headers=headers)
    assert again.status_code == 401 and error_code(again) == "user_not_found"


@pytest.mark.case("T044")
def test_delete_account_wrong_password(client, auth, db):
    headers, _ = auth
    make_report(client, headers, "Mine")
    for body in ({"password": "Wrong1234"}, {"password": ""}, {}):
        r = client.delete("/api/auth/me", json=body, headers=headers)
        assert r.status_code == 401 and error_code(r) == "invalid_credentials", body
    assert db.users.count_documents({}) == 1 and db.reports.count_documents({}) == 1
