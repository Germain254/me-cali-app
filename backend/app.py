import json
import os
import re
import secrets
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import pymysql
from flask import Flask, current_app, g, jsonify, request, send_from_directory
from flask_cors import CORS
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash


ROOT = Path(__file__).resolve().parent
PROJECT_ROOT = ROOT.parent
MYSQL_SCHEMA_PATH = ROOT / "schema.sql"
TEST_SCHEMA_PATH = ROOT / "test_schema.sql"
TOKEN_MAX_AGE_SECONDS = 12 * 60 * 60
ALLOWED_STORAGE_KEYS = {
    "calisthenics-client-records",
    "calisthenics-attendance-records",
    "calisthenics-payment-records",
    "calisthenics-routines",
    "calisthenics-exercises",
    "calisthenics-video-library",
    "calisthenics-call-bookings",
    "calisthenics-app-theme",
}


class AuthenticationRequired(Exception):
    pass


def create_app(test_config=None):
    app = Flask(
        __name__,
        static_folder=str(PROJECT_ROOT / "build"),
        static_url_path="/static",
    )
    app.config.update(
        SECRET_KEY=os.environ.get("CALISTHENICS_SECRET_KEY", ""),
        MYSQL_HOST=os.environ.get("MYSQL_HOST", ""),
        MYSQL_USER=os.environ.get("MYSQL_USER", ""),
        MYSQL_PASSWORD=os.environ.get("MYSQL_PASSWORD", ""),
        MYSQL_DATABASE=os.environ.get("MYSQL_DATABASE", ""),
        MYSQL_PORT=int(os.environ.get("MYSQL_PORT", "3306")),
        FRONTEND_ORIGINS=[
            origin.strip()
            for origin in os.environ.get("FRONTEND_ORIGINS", "").split(",")
            if origin.strip()
        ],
        DATABASE=None,
        TESTING=False,
        MAX_CONTENT_LENGTH=10 * 1024 * 1024,
    )
    if test_config:
        app.config.update(test_config)
    if not app.config["SECRET_KEY"]:
        raise RuntimeError("Set CALISTHENICS_SECRET_KEY before starting the API.")
    if app.config["DATABASE"]:
        if not app.config["TESTING"]:
            raise RuntimeError("SQLite is supported only by the automated test configuration.")
        initialize_test_database(app.config["DATABASE"])
    else:
        initialize_mysql_database(app.config)

    @app.errorhandler(AuthenticationRequired)
    def handle_authentication_required(_error):
        del _error
        return jsonify({"message": "Authentication required."}), 401

    if app.config["FRONTEND_ORIGINS"]:
        CORS(
            app,
            origins=app.config["FRONTEND_ORIGINS"],
            allow_headers=["Authorization", "Content-Type"],
            methods=["GET", "POST", "PATCH", "PUT", "OPTIONS"],
            supports_credentials=False,
        )

    @app.teardown_appcontext
    def close_database(_error=None):
        del _error
        database = g.pop("database", None)
        if database is not None:
            database.close()

    def current_account() -> dict[str, Any] | None:
        authorization = request.headers.get("Authorization", "")
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token:
            return None
        try:
            payload = token_serializer().loads(token, max_age=TOKEN_MAX_AGE_SECONDS)
        except (BadSignature, SignatureExpired):
            return None
        if not isinstance(payload, dict) or payload.get("type") not in {"trainer", "client"}:
            return None
        token_row = db_one(
            """SELECT id, account_type, account_id FROM api_tokens
               WHERE id = ? AND revoked = ? AND expires_at > ?""",
            (
                payload.get("jti", ""),
                False,
                datetime.now(timezone.utc).replace(tzinfo=None).isoformat(sep=" "),
            ),
        )
        if not token_row or token_row["account_type"] != payload["type"]:
            return None
        if token_row["account_id"] != payload.get("sub"):
            return None
        if payload["type"] == "trainer":
            account = db_one(
                "SELECT id, name, phone, email FROM users WHERE id = ?",
                (token_row["account_id"],),
            )
            return {"type": "trainer", **account} if account else None
        account = db_one(
            """SELECT ca.id AS account_id, ca.trainer_id, ca.client_id, ca.email,
                      ca.theme, ca.must_change_password, u.name AS trainer_name
               FROM client_accounts ca JOIN users u ON u.id = ca.trainer_id
               WHERE ca.id = ?""",
            (token_row["account_id"],),
        )
        return {"type": "client", **account} if account else None

    def require_account(account_type: str | None = None) -> dict[str, Any]:
        account = current_account()
        if not account or (account_type and account["type"] != account_type):
            raise AuthenticationRequired
        return account

    def trainer_data(trainer_id):
        rows = db_all(
            "SELECT storage_key, value_json FROM app_data WHERE user_id = ?",
            (trainer_id,),
        )
        return {row["storage_key"]: decode_json(row["value_json"]) for row in rows}

    def save_trainer_data(trainer_id, storage_key, value):
        serialized = json.dumps(value, ensure_ascii=False, allow_nan=False)
        if app.config["DATABASE"]:
            db_execute(
                """INSERT INTO app_data (user_id, storage_key, value_json) VALUES (?, ?, ?)
                   ON CONFLICT(user_id, storage_key) DO UPDATE SET value_json = excluded.value_json,
                   updated_at = CURRENT_TIMESTAMP""",
                (trainer_id, storage_key, serialized),
            )
        else:
            db_execute(
                """INSERT INTO app_data (user_id, storage_key, value_json) VALUES (?, ?, ?)
                   ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)""",
                (trainer_id, storage_key, serialized),
            )

    def client_profile(account):
        records = trainer_data(account["trainer_id"]).get("calisthenics-client-records", [])
        if not isinstance(records, list):
            return None
        record = next(
            (item for item in records if isinstance(item, dict) and item.get("id") == account["client_id"]),
            None,
        )
        return {**record, "email": account["email"]} if record else None

    def issue_token(account_type, account_id):
        token_id = str(uuid.uuid4())
        expires_at = datetime.now(timezone.utc) + timedelta(seconds=TOKEN_MAX_AGE_SECONDS)
        db_execute(
            """INSERT INTO api_tokens (id, account_type, account_id, expires_at)
               VALUES (?, ?, ?, ?)""",
            (
                token_id,
                account_type,
                account_id,
                expires_at.replace(tzinfo=None).isoformat(sep=" "),
            ),
        )
        return token_serializer().dumps({
            "jti": token_id,
            "type": account_type,
            "sub": account_id,
        })

    def auth_response(account_type, account_id, profile=None, must_change_password=False, theme=None):
        token = issue_token(account_type, account_id)
        db().commit()
        if account_type == "trainer":
            user = account_user(db_one(
                "SELECT id, name, phone, email FROM users WHERE id = ?", (account_id,)
            ))
        else:
            if profile is None:
                raise ValueError("A client profile is required for a client token.")
            user = {
                "id": account_id,
                "name": profile["name"],
                "email": profile["email"],
                "role": "client",
            }
        response = {
            "message": "Signed in.",
            "accessToken": token,
            "user": user,
            "mustChangePassword": bool(must_change_password),
        }
        if account_type == "client":
            response.update({"client": profile, "theme": theme or "dark"})
        return response

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok"})

    @app.post("/api/signup")
    def signup():
        data = request.form if request.form else request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"message": "Valid account details are required."}), 400
        name = str(data.get("name", "")).strip()
        phone = str(data.get("phone", "")).strip()
        email = str(data.get("email", "")).strip().lower()
        password = data.get("password", "")
        if not name or not phone or not valid_email(email) or not isinstance(password, str):
            return jsonify({"message": "Enter a name, phone, valid email, and password."}), 400
        if not 10 <= len(password) <= 1024:
            return jsonify({"message": "Password must be between 10 and 1024 characters."}), 400
        try:
            user_id = str(uuid.uuid4())
            db_execute(
                """INSERT INTO users (id, name, phone, email, password_hash)
                   VALUES (?, ?, ?, ?, ?)""",
                (user_id, name, phone, email, generate_password_hash(password)),
            )
            payload = auth_response("trainer", user_id)
        except Exception as error:
            db().rollback()
            if is_integrity_error(error):
                return jsonify({"message": "An account with this email already exists."}), 409
            raise
        return jsonify(payload), 201

    @app.post("/api/signin")
    @app.post("/api/Asignin")
    def signin():
        data = request.form if request.form else request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"message": "Valid sign-in details are required."}), 400
        email = str(data.get("email", "")).strip().lower()
        password = data.get("password", "")
        user = db_one(
            "SELECT id, name, phone, email, password_hash FROM users WHERE email = ?",
            (email,),
        )
        if not user or not isinstance(password, str) or not check_password_hash(
            user["password_hash"], password
        ):
            return jsonify({"message": "Email or password is incorrect."}), 401
        return jsonify(auth_response("trainer", user["id"]))

    @app.post("/api/auth/logout")
    def trainer_logout():
        return revoke_current_token("trainer")

    @app.get("/api/auth/me")
    def trainer_auth_me():
        account = require_account("trainer")
        return jsonify({"user": account_user(account)})

    @app.patch("/api/profile")
    def update_trainer_profile():
        account = require_account("trainer")
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or set(body) - {"name", "email"}:
            return jsonify({"message": "A valid account profile is required."}), 400
        name = str(body.get("name", "")).strip()
        email = str(body.get("email", "")).strip().lower()
        if not name or not email or not valid_email(email):
            return jsonify({"message": "Enter a name and a valid email address."}), 400
        try:
            db_execute(
                "UPDATE users SET name = ?, email = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (name, email, account["id"]),
            )
            db().commit()
        except Exception as error:
            db().rollback()
            if is_integrity_error(error):
                return jsonify({"message": "An account with this email already exists."}), 409
            raise
        return jsonify({"user": account_user(db_one(
            "SELECT id, name, phone, email FROM users WHERE id = ?", (account["id"],)
        ))})

    @app.post("/api/password")
    def change_trainer_password():
        account = require_account("trainer")
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or set(body) != {"currentPassword", "newPassword"}:
            return jsonify({"message": "Valid current and new passwords are required."}), 400
        current_password = body.get("currentPassword")
        new_password = body.get("newPassword")
        if not isinstance(new_password, str) or not 10 <= len(new_password) <= 1024:
            return jsonify({"message": "New password must be between 10 and 1024 characters."}), 400
        stored = db_one("SELECT password_hash FROM users WHERE id = ?", (account["id"],))
        if not isinstance(current_password, str) or not check_password_hash(
            stored["password_hash"], current_password
        ):
            return jsonify({"message": "Current password is incorrect."}), 401
        db_execute(
            "UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (generate_password_hash(new_password), account["id"]),
        )
        db_execute(
            """UPDATE api_tokens SET revoked = ? WHERE account_type = ? AND account_id = ?
               AND id <> ?""",
            (True, "trainer", account["id"], bearer_token_id()),
        )
        db().commit()
        return jsonify({"message": "Password updated."})

    @app.get("/api/data")
    def get_app_data():
        account = require_account("trainer")
        rows = db_all(
            "SELECT storage_key, value_json FROM app_data WHERE user_id = ?",
            (account["id"],),
        )
        user = db_one("SELECT data_initialized FROM users WHERE id = ?", (account["id"],))
        return jsonify({
            "data": {row["storage_key"]: decode_json(row["value_json"]) for row in rows},
            "initialized": bool(user["data_initialized"]),
        })

    @app.post("/api/data/initialize")
    def initialize_app_data():
        account = require_account("trainer")
        body = request.get_json(silent=True)
        entries = body.get("data") if isinstance(body, dict) else None
        if not isinstance(entries, dict) or not set(entries).issubset(ALLOWED_STORAGE_KEYS):
            return jsonify({"message": "A valid app data object is required."}), 400
        initialized = db_one("SELECT data_initialized FROM users WHERE id = ?", (account["id"],))
        if initialized["data_initialized"]:
            return jsonify({"message": "Account data has already been initialized."}), 409
        try:
            for key, value in entries.items():
                save_trainer_data(account["id"], key, value)
            db_execute("UPDATE users SET data_initialized = ? WHERE id = ?", (True, account["id"]))
            db().commit()
        except (TypeError, ValueError):
            db().rollback()
            return jsonify({"message": "The supplied values are not valid JSON."}), 400
        return jsonify({"initialized": True})

    @app.put("/api/data/<storage_key>")
    def put_app_data(storage_key):
        account = require_account("trainer")
        body = request.get_json(silent=True)
        if storage_key not in ALLOWED_STORAGE_KEYS:
            return jsonify({"message": "Unknown app data collection."}), 404
        if not isinstance(body, dict) or "value" not in body:
            return jsonify({"message": "A JSON value is required."}), 400
        try:
            if storage_key == "calisthenics-client-records":
                remove_deleted_client_accounts(account["id"], body["value"])
            save_trainer_data(account["id"], storage_key, body["value"])
            db().commit()
        except (TypeError, ValueError):
            db().rollback()
            return jsonify({"message": "The supplied value is not valid JSON."}), 400
        return jsonify({"saved": True})

    @app.put("/api/data")
    def put_app_data_batch():
        account = require_account("trainer")
        body = request.get_json(silent=True)
        entries = body.get("data") if isinstance(body, dict) else None
        if not isinstance(entries, dict) or not entries or not set(entries).issubset(ALLOWED_STORAGE_KEYS):
            return jsonify({"message": "A non-empty object of known app data collections is required."}), 400
        try:
            for key, value in entries.items():
                if key == "calisthenics-client-records":
                    remove_deleted_client_accounts(account["id"], value)
                save_trainer_data(account["id"], key, value)
            db().commit()
        except (TypeError, ValueError):
            db().rollback()
            return jsonify({"message": "The supplied values are not valid JSON."}), 400
        return jsonify({"saved": True})

    @app.post("/api/client/signup")
    def client_signup():
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return jsonify({"message": "Valid client details are required."}), 400
        name = str(body.get("name", "")).strip()
        email = str(body.get("email", "")).strip().lower()
        phone = str(body.get("phone", "")).strip()
        password = body.get("password", "")
        if not name or not valid_email(email) or not isinstance(password, str):
            return jsonify({"message": "Enter your name, a valid email, and a password."}), 400
        if not 10 <= len(password) <= 1024:
            return jsonify({"message": "Password must be between 10 and 1024 characters."}), 400
        trainers = db_all("SELECT id FROM users")
        if len(trainers) != 1:
            return jsonify({"message": "Client signup is available only when exactly one trainer account exists."}), 409
        trainer_id = trainers[0]["id"]
        trainer_data_rows = trainer_data(trainer_id)
        clients = trainer_data_rows.get("calisthenics-client-records", [])
        if not isinstance(clients, list):
            return jsonify({"message": "Trainer client records are invalid. Contact the trainer."}), 409
        if any(isinstance(item, dict) and str(item.get("email", "")).casefold() == email for item in clients):
            return jsonify({"message": "A client with this email already exists."}), 409
        client_id = str(uuid.uuid4())
        account_id = str(uuid.uuid4())
        client = {
            "id": client_id,
            "name": name,
            "email": email,
            "hasClientAccount": True,
            "age": "",
            "phone": phone,
            "gender": "",
            "medicalConditions": "",
            "dateJoined": datetime.now().date().isoformat(),
            "monthlyFee": "",
            "status": "Active",
        }
        try:
            db_execute(
                """INSERT INTO client_accounts
                   (id, trainer_id, client_id, email, password_hash)
                   VALUES (?, ?, ?, ?, ?)""",
                (account_id, trainer_id, client_id, email, generate_password_hash(password)),
            )
            save_trainer_data(trainer_id, "calisthenics-client-records", [*clients, client])
            db().commit()
        except Exception as error:
            db().rollback()
            if is_integrity_error(error):
                return jsonify({"message": "An account with this email already exists."}), 409
            raise
        response = auth_response("client", account_id, client, theme="dark")
        response["message"] = "Client account created."
        return jsonify(response), 201

    @app.post("/api/client/signin")
    def client_signin():
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return jsonify({"message": "Valid sign-in details are required."}), 400
        email = str(body.get("email", "")).strip().lower()
        password = body.get("password", "")
        account = db_one(
            """SELECT id, trainer_id, client_id, email, password_hash, theme, must_change_password
               FROM client_accounts WHERE email = ?""",
            (email,),
        )
        if not account or not isinstance(password, str) or not check_password_hash(
            account["password_hash"], password
        ):
            return jsonify({"message": "Email or password is incorrect."}), 401
        profile = client_profile(account)
        if not profile:
            return jsonify({"message": "Your client record could not be found. Contact the trainer."}), 409
        return jsonify(auth_response(
            "client",
            account["id"],
            profile,
            account["must_change_password"],
            account["theme"],
        ))

    @app.get("/api/client/auth/me")
    def client_auth_me():
        account = require_account("client")
        profile = client_profile(account)
        if not profile:
            return jsonify({"message": "Your client record could not be found. Contact the trainer."}), 404
        return jsonify({
            "user": {"id": account["account_id"], "name": profile["name"], "email": account["email"], "role": "client"},
            "client": profile,
            "theme": account["theme"],
            "mustChangePassword": bool(account["must_change_password"]),
        })

    @app.post("/api/client/logout")
    def client_logout():
        return revoke_current_token("client")

    @app.get("/api/client/data")
    def get_client_data():
        account = require_account("client")
        if account["must_change_password"]:
            return jsonify({"message": "Set a new password before opening your client portal."}), 403
        profile = client_profile(account)
        if not profile:
            return jsonify({"message": "Your client record could not be found."}), 404
        source = trainer_data(account["trainer_id"])
        client_name = profile["name"].casefold()
        clients = source.get("calisthenics-client-records", [])
        if not isinstance(clients, list):
            clients = []
        unique_name = sum(
            1 for item in clients
            if isinstance(item, dict) and str(item.get("name", "")).casefold() == client_name
        ) == 1

        def belongs_to_client(item):
            return item.get("clientId") == account["client_id"] or (
                unique_name
                and not item.get("clientId")
                and str(item.get("clientName", "")).casefold() == client_name
            )

        routines = scoped_records(source, "calisthenics-routines", belongs_to_client)

        def routine_exercises(routine):
            exercises = routine.get("exercises", [])
            return exercises if isinstance(exercises, list) else []

        exercise_ids = {
            exercise.get("exerciseId")
            for routine in routines
            for exercise in routine_exercises(routine)
            if isinstance(exercise, dict) and exercise.get("exerciseId")
        }
        exercises = scoped_records(
            source,
            "calisthenics-exercises",
            lambda item: item.get("id") in exercise_ids,
        )
        video_ids = {
            exercise.get("videoId")
            for exercise in exercises
            if exercise.get("videoId")
        }
        video_ids.update(
            exercise.get("videoId")
            for routine in routines
            for exercise in routine_exercises(routine)
            if isinstance(exercise, dict) and exercise.get("videoId")
        )
        videos = scoped_records(
            source,
            "calisthenics-video-library",
            lambda item: item.get("id") in video_ids or item.get("videoId") in video_ids,
        )
        return jsonify({
            "client": profile,
            "data": {
                "calisthenics-client-records": [profile],
                "calisthenics-attendance-records": scoped_records(source, "calisthenics-attendance-records", belongs_to_client),
                "calisthenics-payment-records": scoped_records(source, "calisthenics-payment-records", belongs_to_client),
                "calisthenics-routines": routines,
                "calisthenics-exercises": exercises,
                "calisthenics-video-library": videos,
                "calisthenics-call-bookings": scoped_records(source, "calisthenics-call-bookings", belongs_to_client),
            },
        })

    @app.patch("/api/client/settings")
    def update_client_settings():
        account = require_account("client")
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or set(body) != {"theme"} or body["theme"] not in {"dark", "light"}:
            return jsonify({"message": "Choose a valid dark or light theme."}), 400
        db_execute(
            "UPDATE client_accounts SET theme = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (body["theme"], account["account_id"]),
        )
        db().commit()
        return jsonify({"theme": body["theme"]})

    @app.patch("/api/client/profile")
    def update_client_profile():
        account = require_account("client")
        body = request.get_json(silent=True)
        allowed = {"name", "email", "age", "phone", "gender", "medicalConditions"}
        if not isinstance(body, dict) or set(body) - allowed:
            return jsonify({"message": "Only your personal profile fields can be changed."}), 400
        profile = client_profile(account)
        if not profile:
            return jsonify({"message": "Your client record could not be found."}), 404
        updated = {**profile}
        for field in allowed.intersection(body):
            updated[field] = str(body[field]).strip() if body[field] is not None else ""
        if not updated["name"] or not valid_email(updated["email"]):
            return jsonify({"message": "Enter your name and a valid email address."}), 400
        if updated["gender"] not in {"", "Female", "Male", "Other"}:
            return jsonify({"message": "Choose a valid gender option."}), 400
        if updated["age"] and (
            not updated["age"].isdigit() or not 1 <= int(updated["age"]) <= 120
        ):
            return jsonify({"message": "Age must be a whole number between 1 and 120."}), 400
        if len(updated["name"]) > 120 or len(updated["email"]) > 254 or len(updated["phone"]) > 40:
            return jsonify({"message": "One or more profile fields are too long."}), 400
        clients = trainer_data(account["trainer_id"]).get("calisthenics-client-records", [])
        if not isinstance(clients, list):
            return jsonify({"message": "Client profile records could not be updated."}), 500
        old_name = profile["name"].casefold()
        old_name_unique = sum(
            1 for item in clients
            if isinstance(item, dict) and str(item.get("name", "")).casefold() == old_name
        ) == 1
        for item in clients:
            if isinstance(item, dict) and item.get("id") == account["client_id"]:
                item.update({key: updated[key] for key in allowed})
        try:
            save_trainer_data(account["trainer_id"], "calisthenics-client-records", clients)
            db_execute(
                "UPDATE client_accounts SET email = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (updated["email"], account["account_id"]),
            )
            for key in (
                "calisthenics-attendance-records",
                "calisthenics-payment-records",
                "calisthenics-routines",
                "calisthenics-call-bookings",
            ):
                entries = trainer_data(account["trainer_id"]).get(key, [])
                if not isinstance(entries, list):
                    db().rollback()
                    return jsonify({"message": "Client records could not be updated."}), 500
                for item in entries:
                    if not isinstance(item, dict):
                        continue
                    is_linked = item.get("clientId") == account["client_id"]
                    is_unambiguous_legacy = (
                        old_name_unique
                        and not item.get("clientId")
                        and str(item.get("clientName", "")).casefold() == old_name
                    )
                    if is_linked or is_unambiguous_legacy:
                        item["clientName"] = updated["name"]
                save_trainer_data(account["trainer_id"], key, entries)
            db().commit()
        except Exception as save_error:
            db().rollback()
            if is_integrity_error(save_error):
                return jsonify({"message": "An account with this email already exists."}), 409
            raise
        return jsonify({"client": updated})

    @app.post("/api/client/password")
    def change_client_password():
        account = require_account("client")
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return jsonify({"message": "Valid password details are required."}), 400
        new_password = body.get("newPassword", "")
        if not isinstance(new_password, str) or not 10 <= len(new_password) <= 1024:
            return jsonify({"message": "New password must be between 10 and 1024 characters."}), 400
        if not account["must_change_password"]:
            current_password = body.get("currentPassword", "")
            stored = db_one("SELECT password_hash FROM client_accounts WHERE id = ?", (account["account_id"],))
            if not isinstance(current_password, str) or not check_password_hash(
                stored["password_hash"], current_password
            ):
                return jsonify({"message": "Current password is incorrect."}), 401
        db_execute(
            """UPDATE client_accounts SET password_hash = ?, must_change_password = ?,
               updated_at = CURRENT_TIMESTAMP WHERE id = ?""",
            (generate_password_hash(new_password), False, account["account_id"]),
        )
        db().commit()
        return jsonify({"message": "Password updated.", "mustChangePassword": False})

    @app.post("/api/client/bookings")
    def create_client_booking():
        account = require_account("client")
        if account["must_change_password"]:
            return jsonify({"message": "Set a new password before requesting a coaching call."}), 403
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return jsonify({"message": "A valid call request is required."}), 400
        date_value = body.get("date", "")
        time_value = body.get("time", "")
        room_id = body.get("roomId", "")
        try:
            if not isinstance(date_value, str) or not isinstance(time_value, str):
                raise ValueError
            datetime.strptime(date_value, "%Y-%m-%d")
            datetime.strptime(time_value, "%H:%M")
        except ValueError:
            return jsonify({"message": "Choose a valid date and time."}), 400
        if not isinstance(room_id, str) or not re.fullmatch(r"aspect-calisthenics-[a-f0-9]{32}", room_id):
            return jsonify({"message": "A valid call room is required."}), 400
        profile = client_profile(account)
        if not profile:
            return jsonify({"message": "Your client record could not be found."}), 404
        booking = {
            "id": str(uuid.uuid4()),
            "clientId": account["client_id"],
            "clientName": profile["name"],
            "date": date_value,
            "time": time_value,
            "notes": str(body.get("notes", "")).strip()[:2000],
            "roomId": room_id,
            "status": "booked",
            "requestedBy": "client",
        }
        bookings = trainer_data(account["trainer_id"]).get("calisthenics-call-bookings", [])
        if not isinstance(bookings, list):
            return jsonify({"message": "Call bookings could not be saved."}), 500
        bookings.append(booking)
        save_trainer_data(account["trainer_id"], "calisthenics-call-bookings", bookings)
        db().commit()
        return jsonify({"booking": booking}), 201

    @app.post("/api/client/password-reset")
    def reset_client_password():
        account = require_account("trainer")
        body = request.get_json(silent=True)
        client_id = body.get("clientId") if isinstance(body, dict) else None
        target = db_one(
            "SELECT id, email FROM client_accounts WHERE trainer_id = ? AND client_id = ?",
            (account["id"], client_id),
        )
        if not target:
            return jsonify({"message": "This client has not created a sign-in account."}), 404
        temporary_password = secrets.token_urlsafe(15)
        db_execute(
            """UPDATE client_accounts SET password_hash = ?, must_change_password = ?,
               updated_at = CURRENT_TIMESTAMP WHERE id = ?""",
            (generate_password_hash(temporary_password), True, target["id"]),
        )
        db_execute(
            "UPDATE api_tokens SET revoked = ? WHERE account_type = ? AND account_id = ?",
            (True, "client", target["id"]),
        )
        db().commit()
        return jsonify({
            "email": target["email"],
            "temporaryPassword": temporary_password,
            "mustChangePassword": True,
        })

    @app.get("/", defaults={"path": ""})
    @app.get("/<path:path>")
    def frontend(path):
        if path.startswith("api/"):
            return jsonify({"message": "API endpoint not found."}), 404
        build_dir = PROJECT_ROOT / "build"
        requested = build_dir / path
        if path and requested.is_file():
            return send_from_directory(build_dir, path)
        if (build_dir / "index.html").is_file():
            return send_from_directory(build_dir, "index.html")
        return jsonify({"message": "Frontend build not found. Build the React app first."}), 404

    def revoke_current_token(expected_type):
        require_account(expected_type)
        db_execute("UPDATE api_tokens SET revoked = ? WHERE id = ?", (True, bearer_token_id()))
        db().commit()
        return jsonify({"message": "Signed out."})

    def bearer_token_id():
        authorization = request.headers.get("Authorization", "")
        token = authorization.partition(" ")[2]
        try:
            return token_serializer().loads(token, max_age=TOKEN_MAX_AGE_SECONDS)["jti"]
        except (BadSignature, SignatureExpired, KeyError, TypeError):
            return ""

    def token_serializer():
        return URLSafeTimedSerializer(app.config["SECRET_KEY"], salt="calisthenics-api-token-v1")

    return app


def db() -> Any:
    if "database" not in g:
        if current_app.config["DATABASE"]:
            database = sqlite3.connect(current_app.config["DATABASE"], timeout=10)
            database.row_factory = sqlite3.Row
        else:
            database = pymysql.connect(
                host=current_app.config["MYSQL_HOST"],
                user=current_app.config["MYSQL_USER"],
                password=current_app.config["MYSQL_PASSWORD"],
                database=current_app.config["MYSQL_DATABASE"],
                port=current_app.config["MYSQL_PORT"],
                charset="utf8mb4",
                cursorclass=pymysql.cursors.DictCursor,
                autocommit=False,
                connect_timeout=10,
            )
        g.database = database
    return g.database


def db_execute(sql: str, parameters: tuple | list = ()) -> Any:
    database = db()
    if current_app.config["DATABASE"]:
        return database.execute(sql, parameters)
    cursor = database.cursor()
    cursor.execute(sql.replace("?", "%s"), parameters)
    return cursor


def db_one(sql: str, parameters: tuple | list = ()) -> Any:
    return db_execute(sql, parameters).fetchone()


def db_all(sql: str, parameters: tuple | list = ()) -> list[Any]:
    return db_execute(sql, parameters).fetchall()


def decode_json(value):
    if isinstance(value, (dict, list, int, float, bool)) or value is None:
        return value
    return json.loads(value)


def valid_email(value):
    return isinstance(value, str) and len(value) <= 254 and re.fullmatch(
        r"[^\s@]+@[^\s@]+\.[^\s@]+", value
    ) is not None


def account_user(account):
    return {
        "id": account["id"],
        "name": account["name"],
        "phone": account["phone"],
        "email": account["email"],
    }


def scoped_records(source, key, predicate):
    values = source.get(key, [])
    if not isinstance(values, list):
        return []
    return [item for item in values if isinstance(item, dict) and predicate(item)]


def remove_deleted_client_accounts(trainer_id, clients):
    if not isinstance(clients, list):
        raise ValueError("Trainer client records must be a list.")
    client_ids = [
        item["id"] for item in clients
        if isinstance(item, dict) and isinstance(item.get("id"), str)
    ]
    if client_ids:
        placeholders = ",".join("?" for _ in client_ids)
        db_execute(
            f"DELETE FROM client_accounts WHERE trainer_id = ? AND client_id NOT IN ({placeholders})",
            [trainer_id, *client_ids],
        )
    else:
        db_execute("DELETE FROM client_accounts WHERE trainer_id = ?", (trainer_id,))


def is_integrity_error(error):
    return isinstance(error, sqlite3.IntegrityError) or (
        isinstance(error, pymysql.MySQLError) and getattr(error, "args", [None])[0] == 1062
    )


def initialize_test_database(database_path):
    path = Path(database_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as database:
        database.executescript(TEST_SCHEMA_PATH.read_text(encoding="utf-8"))


def initialize_mysql_database(config):
    required = ("MYSQL_HOST", "MYSQL_USER", "MYSQL_DATABASE")
    missing = [key for key in required if not config[key]]
    if missing:
        raise RuntimeError(
            "Configure MySQL settings before starting the API: "
            + ", ".join(missing)
        )
    connection = pymysql.connect(
        host=config["MYSQL_HOST"],
        user=config["MYSQL_USER"],
        password=config["MYSQL_PASSWORD"],
        database=config["MYSQL_DATABASE"],
        port=config["MYSQL_PORT"],
        charset="utf8mb4",
        autocommit=True,
        connect_timeout=10,
    )
    try:
        with connection.cursor() as cursor:
            statements = MYSQL_SCHEMA_PATH.read_text(encoding="utf-8").split(";")
            for statement in statements:
                if statement.strip():
                    cursor.execute(statement)
    finally:
        connection.close()


if __name__ == "__main__":
    application = create_app()
    application.run(host="127.0.0.1", port=5000, debug=False)
