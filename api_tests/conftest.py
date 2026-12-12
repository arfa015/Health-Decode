"""Test set-up for the HealthDecode API suite.

SAFETY RULES BUILT IN
* The real MONGO_URI / JWT_SECRET / MONGO_DB_NAME from your .env are overridden BEFORE the app loads,
  so the tests can never connect to your real database or use your real secret.
* Default database: mongomock (in memory, nothing is written anywhere).
* Optional real MongoDB mode: only when TEST_MONGO_URI is set, and only for a database whose name
  ends in "_test" and differs from your project database. Only that database is ever touched.
"""
import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from dotenv import dotenv_values  # noqa: E402

_dotenv = dotenv_values(ROOT / ".env")
PROJECT_DB_NAME = os.environ.get("MONGO_DB_NAME") or _dotenv.get("MONGO_DB_NAME") or "healthdecode"

# ---- override real settings BEFORE the application is imported -------------------------------
from api_tests.helpers import TEST_SECRET  # noqa: E402

os.environ["JWT_SECRET"] = TEST_SECRET
os.environ["JWT_EXPIRES_SECONDS"] = "3600"
os.environ["MONGO_URI"] = "mongodb://localhost:1/never-used-by-tests"
os.environ["MONGO_DB_NAME"] = "healthdecode_pytest_unused_test"
os.environ["CORS_ORIGINS"] = "http://localhost:3000"

TEST_MONGO_URI = os.environ.get("TEST_MONGO_URI", "").strip()
TEST_DB_NAME = os.environ.get("TEST_MONGO_DB_NAME", "healthdecode_api_test").strip()
USE_REAL_MONGO = bool(TEST_MONGO_URI)

from flask.testing import FlaskClient  # noqa: E402

from api_tests import reporting  # noqa: E402
from api_tests.helpers import new_user  # noqa: E402
from app import create_app  # noqa: E402

DB_MODE = (f"real MongoDB test database '{TEST_DB_NAME}'" if USE_REAL_MONGO
           else "in-memory mongomock (nothing is stored)")

CALLS = []          # HTTP calls made by the current test (used for the "Actual result" column)
RESULTS = {}        # case id -> result


# ------------------------------------------------------------------ pytest hooks
def pytest_configure(config):
    config.addinivalue_line("markers", "case(id): links a test to a row of the API test plan")
    if USE_REAL_MONGO:
        problems = []
        if not TEST_DB_NAME.endswith("_test"):
            problems.append("TEST_MONGO_DB_NAME must end with '_test'")
        if TEST_DB_NAME == PROJECT_DB_NAME or TEST_DB_NAME in ("admin", "local", "config"):
            problems.append("TEST_MONGO_DB_NAME must differ from your project database")
        if problems:
            raise pytest.UsageError("Refusing to use real MongoDB for tests: " + "; ".join(problems))


def pytest_runtest_setup(item):
    CALLS.clear()


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    marker = item.get_closest_marker("case")
    if marker is None:
        return
    if not (report.when == "call" or (report.when == "setup" and report.outcome != "passed")):
        return
    actual = "; ".join(CALLS[-4:]) if CALLS else "(no HTTP call made)"
    if report.passed:
        status, error = "PASS", ""
    elif report.skipped:
        status = "SKIPPED"
        reason = report.longrepr[2] if isinstance(report.longrepr, tuple) else str(report.longrepr)
        error = reason.replace("Skipped: ", "")
        actual = "Not executed"
    else:
        status = "FAIL"
        error = call.excinfo.exconly() if call.excinfo else str(report.longrepr)
    reporting.merge(RESULTS, marker.args[0], status, reporting.scrub(actual, 300),
                    reporting.scrub(error), item.nodeid, report.duration)


def pytest_sessionfinish(session, exitstatus):
    if RESULTS:
        counts = reporting.write_reports(RESULTS, DB_MODE, Path(__file__).parent / "reports")
        print(f"\n[HealthDecode API tests] report written to api_tests/reports/  {counts}")


# ------------------------------------------------------------------ test client that remembers calls
class RecordingClient(FlaskClient):
    def open(self, *args, **kwargs):
        response = super().open(*args, **kwargs)
        code = ""
        if response.mimetype == "application/json":
            body = response.get_json(silent=True)
            if isinstance(body, dict) and isinstance(body.get("error"), dict):
                code = " " + str(body["error"].get("code"))
        CALLS.append(f"{response.request.method} {response.request.path} -> {response.status_code}{code}")
        return response


# ------------------------------------------------------------------ database / app fixtures
_real_client = {}


def _get_real_client():
    if "c" not in _real_client:
        from pymongo import MongoClient
        c = MongoClient(TEST_MONGO_URI, serverSelectionTimeoutMS=5000)
        try:
            c.admin.command("ping")
        except Exception:
            pytest.exit("Cannot reach the MongoDB given in TEST_MONGO_URI. Is MongoDB running?", returncode=2)
        _real_client["c"] = c
    return _real_client["c"]


@pytest.fixture()
def app():
    if USE_REAL_MONGO:
        client = _get_real_client()
        db = client[TEST_DB_NAME]
        for name in ("users", "reports", "revoked_tokens"):   # only inside the *_test database
            db[name].drop()
        db_name = TEST_DB_NAME
    else:
        import mongomock
        client, db_name = mongomock.MongoClient(), "healthdecode_pytest_unused_test"
    application = create_app({"MONGO_CLIENT": client, "MONGO_DB_NAME": db_name, "TESTING": True})
    application.test_client_class = RecordingClient
    return application


def pytest_unconfigure(config):
    if _real_client.get("c") is not None:
        try:
            _real_client["c"].drop_database(TEST_DB_NAME)     # guarded name, see pytest_configure
        finally:
            _real_client["c"].close()


@pytest.fixture()
def client(app):
    return app.test_client()


@pytest.fixture()
def db(app):
    return app.extensions["mongo_db"]


@pytest.fixture()
def auth(client):
    """A registered, logged-in user: (headers, login_json)."""
    return new_user(client, "asha@example.com", name="Asha Rao")


@pytest.fixture()
def other_auth(client):
    return new_user(client, "ravi@example.com", name="Ravi Kumar")


@pytest.fixture()
def ocr_ready(app):
    """Skip (never fake-pass) OCR tests when Tesseract is not installed."""
    import pytesseract
    cmd = app.config.get("TESSERACT_CMD")
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd
    try:
        pytesseract.get_tesseract_version()
    except Exception:
        pytest.skip("Tesseract OCR is not installed or TESSERACT_CMD is not set; OCR test not executed")
