# Health Decode - Database Handoff (Member 3 -> Member 2)

Version 2. Changes from version 1: `testResults` now matches Member 4's extractor output
(string `value`, separate `numericValue`, nullable fields, four new status values).

## Connection
- URI: mongodb://localhost:27017/
- Database: healthDecode   (exact spelling, capital D)
- Collections: users, reports, testResults

## Flask setup (pymongo)
    pip install pymongo
    from pymongo import MongoClient
    client = MongoClient("mongodb://localhost:27017/")
    db = client["healthDecode"]

## Document shapes (enforced by MongoDB validation)

users
- name: string (required)
- email: string, valid format, UNIQUE (required)
- passwordHash: string (required) - never store plain passwords
- role: "patient" or "admin" (required) - Flask always sets "patient" at registration
- createdAt: datetime (required)

reports
- userId: ObjectId (required) - the owner
- reportName: string (required)
- reportDate: datetime (required) - real datetime, NOT a string
- status: "Uploaded", "Processed" or "Reviewed" (required)
- createdAt: datetime (required)

testResults  (UPDATED)
- reportId: ObjectId (required) - links to reports._id
- parameter: string (required) - comes from Member 4's `test_name`
- status: (required) exactly one of:
    "BELOW RANGE", "WITHIN RANGE", "ABOVE RANGE", "UNKNOWN"   (capitals and spaces matter)
- value: string or null - the result as printed in the report (e.g. "11.2", "Nil")
- numericValue: number or null - the parsed number, or null for text results
- unit: string or null
- referenceRange: string or null - null if the report gives no range

PENDING (waiting for Member 4's sample output, not validated yet):
- explanation: string or null (proposed)
- manual-verification flag/note (exact names and types to be confirmed)
MongoDB accepts extra fields for now, so these can be stored, but their names must be
agreed before the demo.

## Field mapping: Member 4's JSON -> MongoDB

| Member 4 (snake_case) | MongoDB (camelCase) | Type           |
|-----------------------|---------------------|----------------|
| (report being saved)  | reportId            | ObjectId       |
| test_name             | parameter           | string         |
| value                 | value               | string / null  |
| numeric_value         | numericValue        | number / null  |
| unit                  | unit                | string / null  |
| reference_range       | referenceRange      | string / null  |
| status                | status              | one of the 4   |

Member 4's modules stay unchanged. Member 2 converts the names when saving:

    def to_db_result(report_id, item):
        return {
            "reportId": report_id,                    # ObjectId of the saved report
            "parameter": item["test_name"],
            "value": item.get("value"),               # string or None
            "numericValue": item.get("numeric_value"),# int/float or None, never a string
            "unit": item.get("unit"),
            "referenceRange": item.get("reference_range"),
            "status": item["status"],                 # must match the 4 values exactly
        }

Assumption to confirm with Member 4: the status key in their JSON is called "status".

## Important rules
- IDs are ObjectId, not strings. Convert URL strings with bson.ObjectId(id_string).
- Dates must be Python datetime objects, not strings. Use datetime.now(timezone.utc)
  (from datetime import datetime, timezone). datetime.utcnow() is deprecated in newer Python.
- numericValue must be a number or None. If it arrives as a string, MongoDB rejects the document.
- Sort or filter on numericValue, never on value ("9" sorts after "10" as text).
- If a document breaks the rules, MongoDB raises pymongo.errors.WriteError
  ("Document failed validation"). Catch it and return a clear error.
- Duplicate email raises pymongo.errors.DuplicateKeyError. Return "Email already registered".

## Sample operations (Python)

Register:
    from werkzeug.security import generate_password_hash
    db.users.insert_one({
        "name": name, "email": email.lower().strip(),
        "passwordHash": generate_password_hash(password),
        "role": "patient", "createdAt": datetime.now(timezone.utc)
    })

Login lookup:
    user = db.users.find_one({"email": email.lower().strip()})
    if user and check_password_hash(user["passwordHash"], password):
        # create JWT containing str(user["_id"]) and user["role"]

Save a report:
    res = db.reports.insert_one({
        "userId": ObjectId(user_id), "reportName": "Blood Test",
        "reportDate": datetime.now(timezone.utc), "status": "Uploaded",
        "createdAt": datetime.now(timezone.utc)
    })
    report_id = res.inserted_id

Save extracted results (Member 4's output):
    docs = [to_db_result(report_id, item) for item in extracted_items]
    db.testResults.insert_many(docs)

Reports of a user (newest first):
    db.reports.find({"userId": ObjectId(user_id)}).sort("reportDate", -1)

Test results of a report:
    db.testResults.find({"reportId": ObjectId(report_id)})

Results that need attention:
    db.testResults.find({"reportId": ObjectId(report_id),
                         "status": {"$in": ["BELOW RANGE", "ABOVE RANGE", "UNKNOWN"]}})

## Security rules
- Normalize emails with .lower().strip() BEFORE saving and BEFORE login lookup.
- Always filter reports by the logged-in user's id (from the JWT), never by an id the
  browser sends alone. Before returning test results, check the report's userId matches
  the logged-in user.
- Never return passwordHash in any API response.
- Never let the registration form choose the role. Flask sets "patient".
- JWT must expire (e.g. 1 hour). Secret key goes in an environment variable, not in code or GitHub.
- Use sample data only, never real patient data.
