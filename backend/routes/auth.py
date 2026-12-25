from flask import Blueprint, jsonify, request, session
from sqlalchemy import func
from models import db, User, Playlist
from services.auth_service import (
    get_current_user,
    login_required,
    validate_password,
    validate_username,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.route("/me", methods=["GET"])
def me():
    has_users = User.query.count() > 0
    user = get_current_user()
    if user is None:
        return jsonify({
            "authenticated": False,
            "user": None,
            "has_users": has_users,
        })
    return jsonify({
        "authenticated": True,
        "user": user.to_dict(),
        "has_users": has_users,
    })


@auth_bp.route("/register", methods=["POST"])
def register():
    payload = request.get_json(silent=True) or {}
    username, err = validate_username(payload.get("username", ""))
    if err:
        return jsonify({"error": err, "code": "validation_error"}), 400

    password, err = validate_password(payload.get("password", ""))
    if err:
        return jsonify({"error": err, "code": "validation_error"}), 400

    existing = User.query.filter(func.lower(User.username) == username.lower()).first()
    if existing is not None:
        return jsonify({"error": "That username is already taken.", "code": "username_taken"}), 409

    is_first_user = User.query.count() == 0

    user = User(username=username)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    # Preserve any existing single-user playlists created before login was added
    if is_first_user:
        Playlist.query.filter(Playlist.user_id.is_(None)).update(
            {Playlist.user_id: user.id}, synchronize_session=False
        )

    db.session.commit()

    session.clear()
    session.permanent = True
    session["user_id"] = user.id

    return jsonify({
        "authenticated": True,
        "user": user.to_dict(),
    }), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    payload = request.get_json(silent=True) or {}
    username = (payload.get("username") or "").strip()
    password = payload.get("password") or ""

    if not username or not password:
        return jsonify({"error": "Username and password are required.", "code": "validation_error"}), 400

    user = User.query.filter(func.lower(User.username) == username.lower()).first()
    if user is None or not user.check_password(password):
        return jsonify({"error": "Invalid username or password.", "code": "invalid_credentials"}), 401

    session.clear()
    session.permanent = True
    session["user_id"] = user.id

    return jsonify({
        "authenticated": True,
        "user": user.to_dict(),
    })


@auth_bp.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"authenticated": False, "logged_out": True})


@auth_bp.route("/change-password", methods=["POST"])
@login_required
def change_password():
    user = get_current_user()
    payload = request.get_json(silent=True) or {}
    current_password = payload.get("current_password") or ""
    new_password, err = validate_password(payload.get("new_password", ""))
    if err:
        return jsonify({"error": err, "code": "validation_error"}), 400

    if not user.check_password(current_password):
        return jsonify({"error": "Current password is incorrect.", "code": "invalid_credentials"}), 401

    user.set_password(new_password)
    db.session.commit()
    return jsonify({"changed": True, "message": "Password updated successfully."})
