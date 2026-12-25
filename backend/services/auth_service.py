import re
from functools import wraps
from flask import jsonify, session
from models import db, User

USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_.\-]{3,40}$")


def validate_username(username: str) -> tuple[str | None, str | None]:
    if not username or not isinstance(username, str):
        return None, "Username is required."
    cleaned = username.strip()
    if not USERNAME_PATTERN.match(cleaned):
        return None, "Username must be 3–40 characters using letters, numbers, underscores, dots, or hyphens."
    return cleaned, None


def validate_password(password: str) -> tuple[str | None, str | None]:
    if not password or not isinstance(password, str):
        return None, "Password is required."
    if len(password) < 6:
        return None, "Password must be at least 6 characters long."
    if len(password) > 200:
        return None, "Password is too long."
    return password, None


def get_current_user() -> User | None:
    user_id = session.get("user_id")
    if not user_id:
        return None
    return db.session.get(User, user_id)


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if user is None:
            session.pop("user_id", None)
            return jsonify({"error": "Authentication required.", "code": "unauthorized"}), 401
        return fn(*args, **kwargs)
    return wrapper
