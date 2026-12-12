# HealthDecode Backend (Flask + MongoDB + JWT + OCR)

Educational lab-report explainer. **It does not diagnose.** Every report response carries a disclaimer.

## What is where
```
app.py                  Flask app factory, CORS, error handlers (run this)
wsgi.py                 Entry point for production servers (waitress)
config.py               Reads settings from .env (JWT secret is mandatory, never hard-coded)
db.py                   MongoDB connection + indexes
routes/auth_routes.py   register, login, logout, me, update profile, change password, delete account
routes/report_routes.py extract, create, upload, list, view, update, delete, trends
routes/misc_routes.py   /api/health, /api/glossary, /api/admin/users (admin only)
services/extraction_service.py  PDF text + OCR (Tesseract) for JPG/PNG/scanned PDFs
services/analysis_service.py    finds tests, values, units, ranges; low/normal/high; plain explanations
services/reference_data.py      built-in test knowledge (36 tests) + the disclaimer text
utils/jwt_helper.py     creates/verifies tokens (1 hour)
utils/decorators.py     @token_required and @role_required
utils/validators.py     input checks
scripts/seed_sample_data.py     inserts a demo user + sample report
tests/                  41 automated tests (use an in-memory fake MongoDB)
docs/API.md, docs/DATABASE.md   endpoint list and collection design
```

## Setup on Windows (PowerShell)
```powershell
cd path\to\healthdecode-backend
python -m venv venv
.\venv\Scripts\Activate.ps1            # if blocked: Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
pip install -r requirements.txt
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"   # copy the output into JWT_SECRET in .env
```
1. Edit `.env`: set `JWT_SECRET`, `MONGO_URI` (local `mongodb://localhost:27017` or your MongoDB Atlas / teammate's URI) and `TESSERACT_CMD`.
2. Install **Tesseract** (https://github.com/UB-Mannheim/tesseract/wiki). Default path is already in `.env.example`.
3. Make sure MongoDB is running, then:
```powershell
python app.py
```
The log should say `MongoDB connected`. Open http://127.0.0.1:5000/api/health, which should show `"database":"connected"`.

Optional sample data: `python scripts/seed_sample_data.py` (demo login `demo@example.com` / `Demo12345`).
Run the tests: `python -m pytest -q`

## How JWT works here (the short version)
1. `POST /api/auth/login` checks the email and the bcrypt password hash.
2. If correct, `create_access_token()` builds a token holding `sub` (user `_id`), `role`, `jti` (unique id), `iat`, and `exp` (**1 hour later**) and signs it with `JWT_SECRET`.
3. The frontend sends it on every later request as `Authorization: Bearer <token>`.
4. `@token_required` checks the signature and expiry, checks the token was not logged out, loads the user from MongoDB, and puts it in `g.current_user`. Otherwise it answers `401`.
5. `@role_required("admin")` adds a role check (`403` if not allowed). The role is read from the database, not trusted from the token.
6. `POST /api/auth/logout` stores the token's `jti` in `revoked_tokens` until it would have expired.

Protect any new route like this:
```python
@bp.get("/something")
@token_required
def something():
    user = g.current_user
```

## Quick manual test (PowerShell)
```powershell
$b = @{name="Asha Rao"; email="asha@example.com"; password="Secret123"} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:5000/api/auth/register -ContentType "application/json" -Body $b
$l = @{email="asha@example.com"; password="Secret123"} | ConvertTo-Json
$r = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:5000/api/auth/login -ContentType "application/json" -Body $l
$r.user          # check id and role
Invoke-RestMethod -Uri http://127.0.0.1:5000/api/auth/me -Headers @{Authorization="Bearer $($r.token)"}
```
In Postman: upload with **Body → form-data → key `file` (type File)** to `POST /api/reports/upload`.

## Connecting your frontend
The deployed frontend is currently a **demo with no API calls**, so field names are defined by `docs/API.md`. The frontend developer should:
- Sign-up form → `POST /api/auth/register`; login form → `POST /api/auth/login`, then keep `token` (and send it as `Bearer`).
- Analyze report → "Browse files" → `POST /api/reports/extract`, show the returned `items` in the review table, then `POST /api/reports` with the (edited) items. "Enter values manually" → `POST /api/reports` directly. Or use `POST /api/reports/upload` for one step.
- My reports → `GET /api/reports`; open one → `GET /api/reports/{id}`; delete → `DELETE /api/reports/{id}`.
- Health trends → `GET /api/reports/trends?test=...`; Medical glossary → `GET /api/glossary`.
- Settings → `PATCH /api/auth/me`, `DELETE /api/auth/me`.
- Handle `401` by sending the user to the login page.
Add the real frontend address to `CORS_ORIGINS` in `.env` (a deployed frontend and `localhost` are already included).

## Security checklist
- Passwords: bcrypt hashes only. Tokens: signed, 1-hour expiry, revocable at logout.
- `.env` is in `.gitignore`. Check with `git status` before every push. Commit only `.env.example`.
- Uploads: type checked by file *contents*, 10 MB limit, 10-page limit, processed in memory and never stored on disk.
- Every report query is filtered by the owner's id, so other users get `404`.
- Errors are JSON and never show stack traces. Responses use `Cache-Control: no-store`.

## Deployment basics
- Production server: `pip install waitress` is already in requirements; run `waitress-serve --port=5000 wsgi:app`.
- Set the same environment variables on the host (never upload `.env`). Use MongoDB Atlas or a protected MongoDB, and HTTPS in front of the API.
- Install Tesseract on the server (Linux: `apt install tesseract-ocr`) and set `TESSERACT_CMD` if needed.

## Known limits (be honest in your demo)
- Built-in ranges are typical adult values for education; a range printed on the report always takes priority.
- OCR can misread numbers, so the review step (`/extract` then `POST /api/reports`) matters. Reports where each test name and value sit on different lines may not be recognised, so use manual entry.
- English text only. Not built yet: forgot-password email, "Ask HealthDecode" chat, "Connect the dots", rate limiting on login (add Flask-Limiter before a public launch).
- If your teammate's database repo uses different collection or field names, compare with `docs/DATABASE.md` and agree on one schema before merging.
