"""The test plan: one line per case.  ID | endpoint | test case | type | expected result."""

_RAW = """
T001|GET /api/health|Database connected|Success|200, database "connected"
T002|GET /api/health|Database ping fails|Failure|503, status "degraded"
T003|GET /api/glossary|Public call, no token|Success|200, list of tests plus disclaimer
T004|GET /api/nope|Unknown route|Failure|404 JSON error, code not_found
T005|POST /api/health|Wrong HTTP method|Failure|405 JSON error, code method_not_allowed
T006|POST /api/auth/register|Valid account|Success|201, user returned, role user, email lowercased
T007|POST /api/auth/register|Password storage|Success|Stored password_hash is bcrypt, never plain text
T008|POST /api/auth/register|Request body sets role admin|Failure|Account is created with role user
T009|POST /api/auth/register|Name too short or missing|Failure|400 validation_error
T010|POST /api/auth/register|Invalid email format|Failure|400 validation_error
T011|POST /api/auth/register|Weak password (short, letters only, digits only, over 72 bytes)|Failure|400 validation_error
T012|POST /api/auth/register|confirm_password does not match|Failure|400 validation_error
T013|POST /api/auth/register|Duplicate email, different letter case|Failure|409 email_exists
T014|POST /api/auth/register|Body is not JSON|Failure|400 invalid_json
T015|POST /api/auth/login|Correct credentials|Success|200, token, expires_in 3600, claims sub, role, jti, iat, exp
T016|POST /api/auth/login|Wrong password|Failure|401 invalid_credentials
T017|POST /api/auth/login|Unknown email|Failure|401, identical error to wrong password
T018|POST /api/auth/login|Missing password|Failure|400 validation_error
T019|POST /api/auth/login|Invalid email format|Failure|400 validation_error
T020|POST /api/auth/login|Inactive account|Failure|401 invalid_credentials
T021|GET /api/auth/me (JWT guard)|Valid token|Success|200, correct user
T022|GET /api/auth/me (JWT guard)|No Authorization header|Failure|401 token_missing
T023|GET /api/auth/me (JWT guard)|Malformed header (no Bearer)|Failure|401 token_missing
T024|GET /api/auth/me (JWT guard)|Garbage token|Failure|401 token_invalid
T025|GET /api/auth/me (JWT guard)|Expired token|Failure|401 token_expired
T026|GET /api/auth/me (JWT guard)|Token signed with wrong secret|Failure|401 token_invalid
T027|GET /api/auth/me (JWT guard)|Token with alg none|Failure|401 token_invalid
T028|GET /api/auth/me (JWT guard)|Token missing required claims|Failure|401 token_invalid
T029|GET /api/auth/me (JWT guard)|Valid token for a deleted user|Failure|401 user_not_found
T030|POST /api/auth/logout|Logout with valid token|Success|200, message Logged out.
T031|POST /api/auth/logout|Reuse token after logout|Failure|401 token_revoked
T032|POST /api/auth/logout|Second logout with same token|Failure|401 token_revoked
T033|POST /api/auth/logout|No token|Failure|401 token_missing
T034|GET /api/auth/me|Profile response|Success|200, no password hash in response
T035|PATCH /api/auth/me|Update name only|Success|200, new name saved
T036|PATCH /api/auth/me|Update email only|Success|200, email saved lowercased
T037|PATCH /api/auth/me|Empty body, no fields|Failure|400 validation_error
T038|PATCH /api/auth/me|Invalid name or email|Failure|400 validation_error
T039|PATCH /api/auth/me|Email used by another account|Failure|409 email_exists
T040|POST /api/auth/change-password|Valid change|Success|200, new password logs in, old one is rejected
T041|POST /api/auth/change-password|Wrong current password|Failure|401 invalid_credentials
T042|POST /api/auth/change-password|Weak new password|Failure|400 validation_error
T043|DELETE /api/auth/me|Correct password|Success|200, user and their reports removed, token then gives 401
T044|DELETE /api/auth/me|Wrong password|Failure|401, nothing deleted
T045|POST /api/reports/upload|Text PDF|Success|201, extraction_method pdf_text, results classified
T046|POST /api/reports/upload|PNG image (OCR)|Success|201, extraction_method ocr
T047|POST /api/reports/upload|JPG image (OCR)|Success|201, extraction_method ocr
T048|POST /api/reports/upload|Scanned PDF (OCR fallback)|Success|201, extraction_method ocr
T049|POST /api/reports/upload|Title and sex form fields|Success|201, title and sex saved on report
T050|POST /api/reports/extract|Valid file|Success|200, items returned, nothing saved
T051|POST /api/reports/extract|Extract, edit a value, then save via POST /api/reports|Success|201, saved report reflects the edited value
T052|POST /api/reports/upload|No file attached|Failure|400 file_required
T053|POST /api/reports/upload|Wrong extension (.txt)|Failure|415 unsupported_file_type
T054|POST /api/reports/upload|File content does not match extension|Failure|415 file_content_mismatch
T055|POST /api/reports/upload|Empty file|Failure|400 empty_file
T056|POST /api/reports/upload|Corrupt PDF|Failure|422 pdf_unreadable
T057|POST /api/reports/upload|Password-protected PDF|Failure|422 pdf_encrypted
T058|POST /api/reports/upload|PDF over 10 pages|Failure|422 pdf_too_long
T059|POST /api/reports/upload|File over 10 MB|Failure|413 file_too_large
T060|POST /api/reports/upload|PDF with no recognisable lab tests|Failure|422 no_tests_found
T061|POST /api/reports/upload|Tesseract not available|Failure|503 ocr_unavailable
T062|POST /api/reports/upload|No token (also checked on /extract)|Failure|401 token_missing
T063|POST /api/reports/upload|Invalid sex value|Failure|400 validation_error
T064|POST /api/reports|Manual entry|Success|201, results analysed, summary counts correct
T065|POST /api/reports|Sex-specific reference ranges|Success|Same value gives different status for male and female
T066|POST /api/reports|Unit conversions (lakhs, mmol/L)|Success|Values normalised, status correct
T067|POST /api/reports|Unknown test name|Success|Result status unknown
T068|POST /api/reports|Empty items list|Failure|400 validation_error
T069|POST /api/reports|More than 100 items|Failure|400 validation_error
T070|POST /api/reports|Non-numeric, infinite or boolean value|Failure|400 validation_error
T071|POST /api/reports|ref_low greater than ref_high|Failure|400 validation_error
T072|POST /api/reports|Title over 120 characters|Failure|400 validation_error
T073|POST /api/reports|No token|Failure|401 token_missing
T074|GET /api/reports|Newest first, no results field in list|Success|200, newest report first
T075|GET /api/reports|Pagination with page and limit|Success|Correct slice and total
T076|GET /api/reports|search filter|Success|Only matching titles returned
T077|GET /api/reports|search containing regex characters|Success|Treated as plain text, no error
T078|GET /api/reports|page or limit not a number|Failure|400 validation_error
T079|GET /api/reports|limit below 1 or above 50|Success|limit clamped to 1 and 50
T080|GET /api/reports|No token|Failure|401 token_missing
T081|GET /api/reports/<id>|Own report|Success|200, full report with results and disclaimer
T082|GET /api/reports/<id>|Invalid id format|Failure|404 report_not_found
T083|GET /api/reports/<id>|Another user's report|Failure|404 report_not_found
T084|PUT /api/reports/<id>|Update items and title|Success|200, analysis recalculated, updated_at changed
T085|PUT /api/reports/<id>|Invalid items|Failure|400 validation_error
T086|PUT /api/reports/<id>|Another user's report|Failure|404 report_not_found
T087|DELETE /api/reports/<id>|Own report|Success|200, later GET returns 404
T088|DELETE /api/reports/<id>|Another user's report|Failure|404, report still exists
T089|DELETE /api/reports/<id>|Invalid id format|Failure|404 report_not_found
T090|GET /api/reports/trends|Hemoglobin across several reports|Success|200, points oldest first
T091|GET /api/reports/trends|Alias name such as Hb|Success|Resolves to hemoglobin
T092|GET /api/reports/trends|Missing test parameter|Failure|400 validation_error
T093|GET /api/reports/trends|Test not in glossary|Failure|404 unknown_test
T094|GET /api/reports/trends|Known test with no data|Success|200, empty points list
T095|GET /api/reports/trends|Other users' data|Success|Only the caller's reports appear
T096|GET /api/admin/users|Admin user|Success|200, user list without password hashes
T097|GET /api/admin/users|Normal user|Failure|403 forbidden
T098|GET /api/admin/users|No token|Failure|401 token_missing
T099|GET /api/admin/users|Role removed in database after token issued|Failure|403 forbidden (role is read fresh from the database)
T100|Any /api route|Database error during request|Failure|503 database_error, JSON body
T101|Any /api route|Unexpected server exception|Failure|500 server_error, JSON body, no stack trace
T102|Any /api route|Response headers|Success|Cache-Control no-store and X-Content-Type-Options nosniff
T103|Any /api route|CORS preflight from allowed and disallowed origins|Success|Allowed origin gets CORS headers, others do not
"""

CASES = {}
for _line in _RAW.strip().splitlines():
    _id, _endpoint, _case, _type, _expected = _line.split("|", 4)
    CASES[_id] = {"id": _id, "endpoint": _endpoint, "case": _case, "type": _type, "expected": _expected}
