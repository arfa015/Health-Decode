"""Health, glossary, error handling, headers and CORS."""
import pytest
from pymongo.errors import PyMongoError

from api_tests.helpers import error_code


class _BoomCollection:
    def __init__(self, exc):
        self._exc = exc

    def __getattr__(self, name):
        def fail(*args, **kwargs):
            raise self._exc
        return fail


class _BoomDB:
    """Stands in for the database and raises the given error on every operation."""

    def __init__(self, exc):
        self._exc = exc

    def __getattr__(self, name):
        return _BoomCollection(self._exc)


class _DeadAdmin:
    def command(self, *args, **kwargs):
        raise RuntimeError("database down")


class _DeadClient:
    admin = _DeadAdmin()


@pytest.mark.case("T001")
def test_health_database_connected(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.get_json()
    assert body["status"] == "ok" and body["database"] == "connected"


@pytest.mark.case("T002")
def test_health_database_down(client, app):
    app.extensions["mongo_client"] = _DeadClient()
    r = client.get("/api/health")
    assert r.status_code == 503
    body = r.get_json()
    assert body["status"] == "degraded" and body["database"] == "unreachable"


@pytest.mark.case("T003")
def test_glossary_public(client):
    r = client.get("/api/glossary")
    assert r.status_code == 200
    body = r.get_json()
    assert len(body["tests"]) > 20
    first = body["tests"][0]
    for key in ("test_key", "name", "category", "unit", "what_it_measures", "if_low", "if_high", "typical_range"):
        assert key in first
    assert "not a medical diagnosis" in body["disclaimer"].lower()


@pytest.mark.case("T004")
def test_unknown_route_returns_json_404(client):
    r = client.get("/api/nope")
    assert r.status_code == 404 and error_code(r) == "not_found"
    assert r.mimetype == "application/json"


@pytest.mark.case("T005")
def test_wrong_method_returns_json_405(client):
    r = client.post("/api/health")
    assert r.status_code == 405 and error_code(r) == "method_not_allowed"


@pytest.mark.case("T100")
def test_database_error_returns_503(client, app):
    app.extensions["mongo_db"] = _BoomDB(PyMongoError("simulated outage"))
    r = client.post("/api/auth/login", json={"email": "a@example.com", "password": "Secret123"})
    assert r.status_code == 503 and error_code(r) == "database_error"
    assert "simulated outage" not in r.get_data(as_text=True)    # internal details are not leaked


@pytest.mark.case("T101")
def test_unexpected_error_returns_json_500_without_stack_trace(client, app):
    app.extensions["mongo_db"] = _BoomDB(RuntimeError("secret internal detail"))
    r = client.post("/api/auth/login", json={"email": "a@example.com", "password": "Secret123"})
    assert r.status_code == 500 and error_code(r) == "server_error"
    text = r.get_data(as_text=True)
    assert "Traceback" not in text and "secret internal detail" not in text


@pytest.mark.case("T102")
def test_security_headers(client):
    r = client.get("/api/glossary")
    assert r.headers.get("Cache-Control") == "no-store"
    assert r.headers.get("X-Content-Type-Options") == "nosniff"


@pytest.mark.case("T103")
def test_cors_allowed_and_blocked_origins(client):
    ok = client.get("/api/glossary", headers={"Origin": "http://localhost:3000"})
    assert ok.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"
    bad = client.get("/api/glossary", headers={"Origin": "http://evil.example"})
    assert "Access-Control-Allow-Origin" not in bad.headers
    pre = client.open("/api/auth/login", method="OPTIONS", headers={
        "Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type,Authorization"})
    assert pre.status_code in (200, 204)
    assert pre.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"
    assert "authorization" in pre.headers.get("Access-Control-Allow-Headers", "").lower()
