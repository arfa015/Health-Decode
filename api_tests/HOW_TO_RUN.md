# HealthDecode API tests - how to run (Windows, VS Code, PowerShell)

These 103 tests cover all 18 endpoints. They NEVER touch your real database or real JWT secret:
the settings from your `.env` are overridden before the app starts, and the tests use an
in-memory database (mongomock). Your existing `tests/` folder is untouched.

## 1. One-time setup
Copy the `api_tests` and `.vscode` folders into your backend folder (next to `app.py`), then in the
VS Code terminal (View > Terminal, PowerShell):

    cd C:\path\to\healthdecode-backend
    python -m venv .venv
    .\.venv\Scripts\Activate.ps1
    pip install -r requirements.txt

If PowerShell says "running scripts is disabled", run this once, then activate again:

    Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

In VS Code press Ctrl+Shift+P > "Python: Select Interpreter" > choose the one inside `.venv`.

## 2. Run the tests
Terminal:

    python -m pytest api_tests -v

VS Code Testing panel: click the flask icon in the left bar. `.vscode/settings.json` already points
pytest at `api_tests`; press the play button at the top (or beside one test).
(If the panel is empty: Ctrl+Shift+P > "Python: Configure Tests" > pytest > `api_tests`.)

Run only one endpoint area, or one case:

    python -m pytest api_tests\test_auth.py -v
    python -m pytest api_tests -v -k "T084 or update_report"
    python -m pytest api_tests -m "case('T045')"

Run your original tests as well (separately or together):

    python -m pytest tests
    python -m pytest tests api_tests

## 3. Read the report
Every run rewrites `api_tests\reports\`:

    start api_tests\reports\test_report.html     (colour-coded table; opens in the browser)
    api_tests\reports\test_report.csv            (open in Excel)
    api_tests\reports\test_report.md
    api_tests\reports\test_results.json

Columns: API endpoint, Test case, Expected result, Actual result (the real HTTP status and error
code), PASS/FAIL/SKIPPED, Error details. Tokens, secrets and Mongo URIs are masked in the report.

## 4. OCR tests (PNG, JPG, scanned PDF) need Tesseract
Without Tesseract these 3 tests are reported as SKIPPED (never as PASS). To run them:
install Tesseract (Windows build from https://github.com/UB-Mannheim/tesseract/wiki), then set in `.env`:

    TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe

## 5. Optional: real MongoDB test database
Default is in-memory. To also test against a real local MongoDB, use a SEPARATE database:

    $env:TEST_MONGO_URI = "mongodb://localhost:27017"
    $env:TEST_MONGO_DB_NAME = "healthdecode_api_test"
    python -m pytest api_tests -v
    Remove-Item Env:TEST_MONGO_URI, Env:TEST_MONGO_DB_NAME     # back to in-memory

Safety guards: the database name must end in `_test` and must differ from your project database,
otherwise pytest refuses to start. Only the collections `users`, `reports`, `revoked_tokens` inside
that test database are cleared, and the test database is dropped at the end. Do not put your
production/Atlas connection string in TEST_MONGO_URI.

## Troubleshooting
* `ModuleNotFoundError: app` -> run from the backend folder (the one containing `app.py`).
* `JWT_SECRET is missing` -> only happens when running tests outside `api_tests`; use the commands above.
* Tests are slow (about 1 minute): bcrypt password hashing is intentionally slow and each test builds a fresh app.
