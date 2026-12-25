import os
from pathlib import Path
from flask import Flask, jsonify
from flask_cors import CORS
from sqlalchemy import inspect, text
from werkzeug.exceptions import HTTPException
from config import Config
from models import db, configure_sqlite_pragmas
from routes import auth_bp, playlists_bp, videos_bp, notes_bp, system_bp


def _ensure_sqlite_parent_dir(database_uri: str):
    if database_uri.startswith("sqlite:///") and database_uri != "sqlite:///:memory:":
        db_file = Path(database_uri[len("sqlite:///"):])
        db_file.parent.mkdir(parents=True, exist_ok=True)


def _run_lightweight_migrations():
    """Add user_id column to existing playlists tables without dropping user data."""
    inspector = inspect(db.engine)
    if "playlists" not in inspector.get_table_names():
        return
    columns = {col["name"] for col in inspector.get_columns("playlists")}
    if "user_id" not in columns:
        with db.engine.begin() as conn:
            conn.execute(text("ALTER TABLE playlists ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_playlists_user_id ON playlists (user_id)"))


def create_app(config_class=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    _ensure_sqlite_parent_dir(app.config["SQLALCHEMY_DATABASE_URI"])

    # Restrict CORS to configured frontend origin(s) with credentials for session cookies
    origins_raw = app.config.get("FRONTEND_ORIGIN", "http://localhost:3000")
    allowed_origins = [o.strip() for o in origins_raw.split(",") if o.strip()]
    CORS(
        app,
        resources={r"/api/*": {"origins": allowed_origins}},
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
        expose_headers=["Content-Disposition"],
        supports_credentials=True,
    )

    db.init_app(app)
    configure_sqlite_pragmas(app)

    with app.app_context():
        db.create_all()
        _run_lightweight_migrations()

    app.register_blueprint(auth_bp)
    app.register_blueprint(playlists_bp)
    app.register_blueprint(videos_bp)
    app.register_blueprint(notes_bp)
    app.register_blueprint(system_bp)

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException):
        if exc.code == 413:
            return jsonify({
                "error": "Uploaded content exceeds the allowed size limit.",
                "code": "payload_too_large",
            }), 413
        return jsonify({
            "error": exc.description or exc.name,
            "code": f"http_{exc.code}",
        }), exc.code

    @app.errorhandler(Exception)
    def handle_unexpected_exception(exc: Exception):
        app.logger.exception("Unhandled server error: %s", exc)
        return jsonify({
            "error": "An unexpected server error occurred.",
            "code": "internal_error",
        }), 500

    return app


app = create_app()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=os.environ.get("FLASK_DEBUG", "0") == "1")
