# Database design (MongoDB)

Database name: `healthdecode` (set `MONGO_DB_NAME` in `.env`). MongoDB creates collections automatically on first insert.

## Collection `users`
One document per account.

| Field | Type | Purpose |
|---|---|---|
| `_id` | ObjectId | Unique id made by MongoDB. Copied into the JWT as `sub` and returned to the frontend as `id`. |
| `name` | string | Full name shown in the profile/Settings page. |
| `email` | string | Login name. Stored lower-case. **Unique index**, so two accounts cannot share one email. |
| `password_hash` | string | bcrypt hash of the password. The real password is never stored and never returned. |
| `role` | string | `"user"` (default) or `"admin"`. Registration always sets `"user"`. |
| `is_active` | bool | Lets you disable an account without deleting it. |
| `created_at`, `updated_at` | datetime (UTC) | Audit information. |

```json
{
  "_id": {"$oid": "656f1c2e9a1b2c3d4e5f6a7b"},
  "name": "Demo User",
  "email": "demo@example.com",
  "password_hash": "$2b$12$....(60 characters)....",
  "role": "user",
  "is_active": true,
  "created_at": {"$date": "2026-12-11T10:00:00Z"},
  "updated_at": {"$date": "2026-12-11T10:00:00Z"}
}
```

## Collection `reports`
One document per analysed report. The uploaded file itself is **not stored**; only the extracted values.

| Field | Type | Purpose |
|---|---|---|
| `_id` | ObjectId | Report id. |
| `user_id` | ObjectId | Owner (`users._id`). Every query filters on this, so users only see their own reports. |
| `title` | string | Name shown in "My reports". |
| `source` | string | `"upload"` or `"manual"`. |
| `file_name`, `file_type` | string/null | Original file name and extension (uploads only). |
| `extraction_method` | string | `pdf_text`, `ocr`, `pdf_text+ocr`, `manual`, or `ocr_or_text_reviewed`. |
| `sex` | string/null | `"male"`, `"female"` or null. Used only to pick default reference ranges. |
| `results` | array | One entry per test: `test_key`, `name`, `category`, `value`, `unit`, `ref_low`, `ref_high`, `ref_source` (`report` = printed on the report, `default` = built-in range), `status` (`low`/`normal`/`high`/`unknown`), `explanation`, `note`. |
| `summary` | object | Counts: `total`, `normal`, `low`, `high`, `unknown`, `needs_review`. |
| `disclaimer` | string | The "not a diagnosis" text saved with the report. |
| `created_at`, `updated_at` | datetime (UTC) | Used for sorting history and trends. Index: `(user_id, created_at desc)`. |

```json
{
  "user_id": {"$oid": "656f1c2e9a1b2c3d4e5f6a7b"},
  "title": "Annual health panel (sample)",
  "source": "manual",
  "extraction_method": "manual",
  "results": [
    {"test_key": "hemoglobin", "name": "Haemoglobin", "value": 10.5, "unit": "g/dL",
     "ref_low": 12.0, "ref_high": 15.5, "ref_source": "report", "status": "low",
     "explanation": "Haemoglobin measures ...", "note": null}
  ],
  "summary": {"total": 1, "normal": 0, "low": 1, "high": 0, "unknown": 0, "needs_review": 1},
  "disclaimer": "HealthDecode gives general educational information ...",
  "created_at": {"$date": "2026-12-11T10:00:00Z"},
  "updated_at": {"$date": "2026-12-11T10:00:00Z"}
}
```

## Collection `revoked_tokens`
Remembers tokens that were logged out.

| Field | Purpose |
|---|---|
| `jti` | Unique id of the token (unique index). |
| `user_id` | Who logged out. |
| `expires_at` | When the token would have expired. A TTL index deletes the row automatically then, so the collection stays small. |

## Make someone an admin (run in mongosh)
```js
use healthdecode
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```
