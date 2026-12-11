
import uuid
from datetime import timedelta

import jwt
from flask import current_app

from utils.responses import utcnow


def create_access_token(user):
    cfg = current_app.config
    now = utcnow()

    payload = {
        "sub": str(user["_id"]),
        "role": user.get("role", "patient"),
        "jti": uuid.uuid4().hex,
        "iat": now,
        "exp": now + timedelta(
            seconds=cfg["JWT_EXPIRES_SECONDS"]
        ),
    }

    return jwt.encode(
        payload,
        cfg["JWT_SECRET"],
        algorithm=cfg["JWT_ALGORITHM"]
    )


def decode_access_token(token):
    cfg = current_app.config

    return jwt.decode(
        token,
        cfg["JWT_SECRET"],
        algorithms=[cfg["JWT_ALGORITHM"]],
        options={
            "require": ["exp", "iat", "sub", "jti"]
        }
    )
