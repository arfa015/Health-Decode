"""MongoDB connection and collection setup (PyMongo)."""
from flask import current_app
from pymongo import ASCENDING, DESCENDING, MongoClient


def init_db(app):
    """Create the MongoDB client once and attach it to the Flask app."""
    client = app.config.get("MONGO_CLIENT") or MongoClient(
        app.config["MONGO_URI"], serverSelectionTimeoutMS=5000
    )
    db = client[app.config["MONGO_DB_NAME"]]
    app.extensions["mongo_client"] = client
    app.extensions["mongo_db"] = db
    return db


def get_db():
    """Use inside a request: returns the database object."""
    return current_app.extensions["mongo_db"]


def check_connection(app) -> bool:
    """Ask MongoDB to answer a 'ping'. True = reachable."""
    try:
        app.extensions["mongo_client"].admin.command("ping")
        return True
    except Exception:
        return False






def ensure_indexes(db):
    # Users: prevent duplicate email accounts
    db.users.create_index(
        [("email", ASCENDING)],
        unique=True
    )

    # Reports: find a user's reports efficiently
    db.reports.create_index(
        [("userId", ASCENDING), ("createdAt", DESCENDING)]
    )

    # Test results: find results belonging to a report
    db.testResults.create_index(
        [("reportId", ASCENDING)]
    )

    # Revoked JWT tokens
    db.revoked_tokens.create_index(
        [("jti", ASCENDING)],
        unique=True
    )

    # Automatically expire revoked tokens after their expiry time
    db.revoked_tokens.create_index(
        [("expires_at", ASCENDING)],
        expireAfterSeconds=0
    )
