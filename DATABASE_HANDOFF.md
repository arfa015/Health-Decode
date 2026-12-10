# Health Decode - Database Handoff (Member 3 -> Member 2)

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
- role: "patient" or "admin" (required)
- createdAt: datetime (required)

reports
- userId: ObjectId (required) - the owner
- reportName: string (required)
- reportDate: datetime (required) - real datetime, NOT a string
- status: "Uploaded", "Processed" or "Reviewed" (required)
- createdAt: datetime (required)

testResults
- reportId: ObjectId (required) - links to reports._id
- parameter: string (required)
- value: number (required) - NOT a string
- unit: string (required)
- referenceRange: string (required)
- status: "Low", "Normal" or "High" (required)

## Important rules
- IDs are ObjectId, not strings. Convert URL strings with bson.ObjectId(id_string).
- Dates must be Python datetime objects (datetime.utcnow()), not strings.
- If a document breaks the rules, MongoDB raises pymongo.errors.WriteError
  ("Document failed validation"). Catch it and return a clear error.
- Duplicate email raises pymongo.errors.DuplicateKeyError. Return "Email already registered".

## Sample operations (Python)

Register:
    from werkzeug.security import generate_password_hash
    db.users.insert_one({
        "name": name, "email": email.lower().strip(),
        "passwordHash": generate_password_hash(password),
        "role": "patient", "createdAt": datetime.utcnow()
    })

Login lookup:
    user = db.users.find_one({"email": email.lower().strip()})
    if user and check_password_hash(user["passwordHash"], password):
        # create JWT containing str(user["_id"]) and user["role"]

Save a report:
    db.reports.insert_one({
        "userId": ObjectId(user_id), "reportName": "Blood Test",
        "reportDate": datetime.utcnow(), "status": "Uploaded",
        "createdAt": datetime.utcnow()
    })

Reports of a user (newest first):
    db.reports.find({"userId": ObjectId(user_id)}).sort("reportDate", -1)

Save test results (Member 4's output):
    db.testResults.insert_many([
        {"reportId": report_id, "parameter": "Haemoglobin", "value": 11.2,
         "unit": "g/dL", "referenceRange": "12-16", "status": "Low"}
    ])

Test results of a report:
    db.testResults.find({"reportId": ObjectId(report_id)})

## Security rules
- Normalize emails with .lower().strip() BEFORE saving and BEFORE login lookup.
- Always filter reports by the logged-in user's id (from the JWT), never by an id the browser sends alone.
  Before returning test results, check the report's userId matches the logged-in user.
- Never return passwordHash in any API response.
- JWT must expire (e.g. 1 hour). Secret key goes in an environment variable, not in code or GitHub.
- Use sample data only, never real patient data.

## Open questions for Member 4
- Do you need more test statuses (e.g. "Critical")? Tell me and I'll update the validation.