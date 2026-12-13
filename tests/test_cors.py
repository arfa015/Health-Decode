"""CORS checks for the local Vite dev server (port 3001)."""
import mongomock
import pytest

from app import create_app

# The list that older .env files (copied from .env.example) still contain.
OLD_ENV_CORS = (
    "https://healthdecode-fukiiwu5.manus.space,"
    "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5500"
)
DEV_ORIGINS = ["http://127.0.0.1:3001", "http://localhost:3001"]


@pytest.fixture()
def old_env_client(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", OLD_ENV_CORS)
    app = create_app({"MONGO_CLIENT": mongomock.MongoClient(), "TESTING": True})
    return app.test_client()


@pytest.mark.parametrize("origin", DEV_ORIGINS)
def test_login_preflight_allows_dev_origin_even_with_old_env(old_env_client, origin):
    r = old_env_client.options(
        "/api/auth/login",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization",
        },
    )
    assert r.status_code == 200
    assert r.headers.get("Access-Control-Allow-Origin") == origin
    assert "POST" in r.headers.get("Access-Control-Allow-Methods", "")
    allowed = r.headers.get("Access-Control-Allow-Headers", "").lower()
    assert "content-type" in allowed and "authorization" in allowed


@pytest.mark.parametrize("origin", DEV_ORIGINS)
def test_login_response_has_cors_header(old_env_client, origin):
    old_env_client.post("/api/auth/register", json={"name": "Asha Rao", "email": "asha@example.com", "password": "Secret123"})
    r = old_env_client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "Secret123"},
        headers={"Origin": origin},
    )
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["token"]
    assert r.headers.get("Access-Control-Allow-Origin") == origin


def test_unknown_origin_is_not_allowed(old_env_client):
    r = old_env_client.options(
        "/api/auth/login",
        headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "Access-Control-Allow-Origin" not in r.headers
