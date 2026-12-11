# HealthDecode API reference

Base URL (development): `http://127.0.0.1:5000`. All bodies are JSON unless stated otherwise.
**Protected** routes need the header `Authorization: Bearer <token>` (token from `/api/auth/login`, valid 1 hour).

**Error format (every endpoint):**
```json
{"error": {"code": "token_expired", "message": "Your session has expired. Please log in again.", "details": {"field": "email"}}}
```
`details` appears only when useful. Common errors on protected routes: `401 token_missing | token_invalid | token_expired | token_revoked | user_not_found`, `403 forbidden` (wrong role).

---
## Public
### GET /api/health
Checks the server and database. **200** `{"status":"ok","database":"connected"}` · **503** `{"status":"degraded","database":"unreachable"}`

### GET /api/glossary
Medical glossary / reference list. **200** `{"tests":[{"test_key","name","category","unit","what_it_measures","if_low","if_high","typical_range","note"}], "disclaimer":"..."}`

---
## Authentication  (`/api/auth`)
### POST /api/auth/register
Create an account. Auth: none.
Request: `{"name":"Asha Rao","email":"asha@example.com","password":"Secret123","confirm_password":"Secret123"}` (`confirm_password` optional).
Rules: name 2–100 chars; valid email; password 8–72 bytes with letters and numbers.
**201** `{"message":"Account created. You can now log in.","user":{"id","name","email","role":"user","created_at"}}`
Errors: `400 validation_error` / `invalid_json` · `409 email_exists`

### POST /api/auth/login
Request: `{"email":"asha@example.com","password":"Secret123"}`. Auth: none.
**200** `{"token":"<jwt>","token_type":"Bearer","expires_in":3600,"user":{"id","name","email","role","created_at"}}`
Errors: `400 validation_error` · `401 invalid_credentials` (same message for wrong email or password)

### POST /api/auth/logout  🔒
No body. Invalidates the current token. **200** `{"message":"Logged out."}`

### GET /api/auth/me  🔒
**200** `{"user":{...}}`

### PATCH /api/auth/me  🔒
Request: `{"name":"New Name","email":"new@example.com"}` (either or both). **200** `{"user":{...}}` · `409 email_exists`

### POST /api/auth/change-password  🔒
Request: `{"current_password":"...","new_password":"..."}`. **200** `{"message":"Password changed."}` · `401 invalid_credentials` · `400 validation_error`

### DELETE /api/auth/me  🔒
Deletes the account and all its reports. Request: `{"password":"..."}`. **200** `{"message":"Account and all saved reports deleted."}` · `401 invalid_credentials`

---
## Reports  (`/api/reports`)  🔒 all routes
### POST /api/reports/extract
Read a file **without saving** so the user can review the table. Request: `multipart/form-data` with field `file` (PDF, JPG or PNG, max 10 MB).
**200** `{"extraction_method":"pdf_text|ocr|pdf_text+ocr","pages":1,"items":[{"name","value","unit","ref_low","ref_high"}],"text_preview":"...","message":"..."}`
Errors: `400 file_required | empty_file | invalid_file` · `413 file_too_large` · `415 unsupported_file_type | file_content_mismatch` · `422 pdf_unreadable | pdf_encrypted | pdf_too_long | image_unreadable | no_text_found | no_tests_found | ocr_failed | ocr_timeout` · `503 ocr_unavailable`

### POST /api/reports
Save reviewed/manual values and get the analysis.
Request: `{"title":"Annual panel","sex":"female","source":"manual|upload","file_name":"panel.pdf","items":[{"name":"Haemoglobin","value":10.5,"unit":"g/dL","ref_low":12,"ref_high":15.5}]}`
Only `items` is required (1–100 rows; each needs `name` and numeric `value`; `unit`, `ref_low`, `ref_high` optional). `sex` is `male`, `female` or omitted.
**201** `{"report":{"id","title","source","file_name","file_type","extraction_method","sex","summary","results":[...],"disclaimer","created_at","updated_at"}}`
Each result: `{"test_key","name","category","value","unit","ref_low","ref_high","ref_source":"report|default|null","status":"low|normal|high|unknown","explanation","note"}`
Errors: `400 validation_error | invalid_json`

### POST /api/reports/upload
One-step: upload a file, extract, analyse and save. `multipart/form-data`: `file` (required), `title`, `sex` (optional).
**201** same as `POST /api/reports` · errors same as `/extract`.

### GET /api/reports
History list (newest first). Query: `page` (default 1), `limit` (1–50, default 10), `search` (title contains).
**200** `{"reports":[{"id","title","source","file_name","summary","created_at",...}],"page":1,"limit":10,"total":3}`

### GET /api/reports/trends?test=hemoglobin
Values of one test across your reports (oldest first). `test` can be a key from the glossary or a name like `Hb`.
**200** `{"test_key","name","points":[{"report_id","date","value","unit","status"}]}` · `400` · `404 unknown_test`

### GET /api/reports/{id}
**200** `{"report":{...full report...}}` · `404 report_not_found` (also returned for other people's reports)

### PUT /api/reports/{id}
Correct values; analysis is recalculated. Request: `{"items":[...], "title":"optional", "sex":"optional"}`. **200** `{"report":{...}}` · `400` · `404`

### DELETE /api/reports/{id}
**200** `{"message":"Report deleted."}` · `404`

---
## Admin
### GET /api/admin/users  🔒 role `admin`
**200** `{"users":[{"id","name","email","role","created_at"}]}` · `403 forbidden` for normal users
