
"""HealthDecode backend - application factory.
Run for development: python app.py
"""

import logging
import os

from flask import Flask, request
from flask_cors import CORS
from pymongo.errors import PyMongoError
from werkzeug.exceptions import HTTPException

from config import load_config
from db import check_connection, ensure_indexes, init_db
from utils.responses import ApiError, error_response

log = logging.getLogger("healthdecode")


def create_app(overrides=None):
    app = Flask(__name__)

    # Debug: print every incoming request
    @app.before_request
    def debug_request():
        print("REQUEST RECEIVED:", request.method, request.path)

    # Load configuration
    app.config.update(load_config())

    if overrides:
        app.config.update(overrides)

    logging.basicConfig(level=logging.INFO)

    # CORS configuration
    CORS(
        app,
        resources={
            r"/api/*": {"origins": app.config["CORS_ORIGINS"]}
        },
        allow_headers=["Authorization", "Content-Type"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
    )

    # Homepage route
    @app.route("/", methods=["GET"])
    def home():
        return {
            "message": "HealthDecode Backend is Running!",
            "status": "success"
        }, 200

    # MongoDB connection
    db = init_db(app)

    if check_connection(app):
        ensure_indexes(db)
        log.info(
            "MongoDB connected: database '%s'",
            app.config["MONGO_DB_NAME"]
        )
    else:
        log.warning(
            "Could NOT reach MongoDB at startup. "
            "Check MONGO_URI and that MongoDB is running."
        )

    # Register API routes
    from routes import auth_routes, misc_routes, report_routes

    for module in (auth_routes, report_routes, misc_routes):
        app.register_blueprint(module.bp)

    # Error handling
    @app.errorhandler(ApiError)
    def handle_api_error(e):
        return error_response(
            e.status,
            e.code,
            e.message,
            e.details
        )

    @app.errorhandler(HTTPException)
    def handle_http_error(e):
        codes = {
            404: "not_found",
            405: "method_not_allowed",
            413: "file_too_large",
            400: "bad_request"
        }

        msg = (
            "The file is larger than the 10 MB limit."
            if e.code == 413
            else e.description
        )

        return error_response(
            e.code,
            codes.get(e.code, "http_error"),
            msg
        )

    @app.errorhandler(PyMongoError)
    def handle_db_error(e):
        log.exception("Database error")

        return error_response(
            503,
            "database_error",
            "The database is temporarily unavailable."
        )

    @app.errorhandler(Exception)
    def handle_unexpected(e):
        log.exception("Unexpected error")

        return error_response(
            500,
            "server_error",
            "Something went wrong on the server."
        )

    # Security headers
    @app.after_request
    def security_headers(resp):
        resp.headers["X-Content-Type-Options"] = "nosniff"

        if request.path.startswith("/api/"):
            resp.headers["Cache-Control"] = "no-store"

        return resp

    return app


if __name__ == "__main__":
    application = create_app()

    # Print all registered routes
    print("\n========== REGISTERED ROUTES ==========")
    print(application.url_map)
    print("=======================================\n")

    application.run(
        host="127.0.0.1",
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "0") == "1"
    )
