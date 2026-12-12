"""Role-protected endpoint: GET /api/admin/users."""
import pytest
from bson import ObjectId

from api_tests.helpers import error_code


def _set_role(db, user_id, role):
    db.users.update_one({"_id": ObjectId(user_id)}, {"$set": {"role": role}})


@pytest.mark.case("T096")
def test_admin_lists_users(client, auth, other_auth, db):
    headers, data = auth
    _set_role(db, data["user"]["id"], "admin")
    r = client.get("/api/admin/users", headers=headers)
    assert r.status_code == 200
    users = r.get_json()["users"]
    assert {u["email"] for u in users} == {"asha@example.com", "ravi@example.com"}
    for u in users:
        assert set(u) == {"id", "name", "email", "role", "created_at"}
    text = r.get_data(as_text=True)
    assert "password_hash" not in text and "$2b$" not in text
    assert next(u for u in users if u["email"] == "asha@example.com")["role"] == "admin"


@pytest.mark.case("T097")
def test_admin_blocks_normal_user(client, auth):
    headers, _ = auth
    r = client.get("/api/admin/users", headers=headers)
    assert r.status_code == 403 and error_code(r) == "forbidden"


@pytest.mark.case("T098")
def test_admin_requires_token(client):
    r = client.get("/api/admin/users")
    assert r.status_code == 401 and error_code(r) == "token_missing"


@pytest.mark.case("T099")
def test_admin_role_is_read_fresh_from_database(client, auth, db):
    headers, data = auth
    _set_role(db, data["user"]["id"], "admin")
    assert client.get("/api/admin/users", headers=headers).status_code == 200
    _set_role(db, data["user"]["id"], "user")                      # demoted while the old token is still valid
    r = client.get("/api/admin/users", headers=headers)
    assert r.status_code == 403 and error_code(r) == "forbidden"
