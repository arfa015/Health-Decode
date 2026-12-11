"""Inserts ONE demo user and ONE sample report so you can test quickly.
Run from the project folder:   python scripts/seed_sample_data.py
Demo login:  demo@example.com / Demo12345   (for local testing only - delete it before a real launch)"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import bcrypt  # noqa: E402
from pymongo.errors import DuplicateKeyError  # noqa: E402

from app import create_app  # noqa: E402
from services import analysis_service as analysis  # noqa: E402
from services.reference_data import DISCLAIMER  # noqa: E402
from utils.responses import utcnow  # noqa: E402

app = create_app()
db = app.extensions["mongo_db"]
now = utcnow()
try:
    uid = db.users.insert_one({
        "name": "Demo User", "email": "demo@example.com",
        "password_hash": bcrypt.hashpw(b"Demo12345", bcrypt.gensalt()).decode(),
        "role": "user", "is_active": True, "created_at": now, "updated_at": now,
    }).inserted_id
    print("Created demo user:", uid)
except DuplicateKeyError:
    uid = db.users.find_one({"email": "demo@example.com"})["_id"]
    print("Demo user already exists:", uid)

items = [
    {"name": "Haemoglobin", "value": 10.5, "unit": "g/dL", "ref_low": 12.0, "ref_high": 15.5},
    {"name": "Glucose", "value": 95, "unit": "mg/dL"},
    {"name": "Platelet count", "value": 250000, "unit": "/uL"},
    {"name": "Total cholesterol", "value": 180, "unit": "mg/dL"},
]
results, summary = analysis.analyze_items(items)
rid = db.reports.insert_one({
    "user_id": uid, "title": "Annual health panel (sample)", "source": "manual", "file_name": None,
    "file_type": None, "extraction_method": "manual", "sex": None, "results": results, "summary": summary,
    "disclaimer": DISCLAIMER, "created_at": now, "updated_at": now,
}).inserted_id
print("Created sample report:", rid)
print("Collections now:", db.list_collection_names())
