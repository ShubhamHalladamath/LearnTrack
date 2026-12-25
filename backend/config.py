import os
import secrets
from datetime import timedelta
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

# Load root .env if present (in Docker env vars are injected directly)
load_dotenv(ROOT_DIR / ".env")
load_dotenv(BASE_DIR / ".env")


def _load_or_create_secret_key(database_uri: str) -> str:
    env_key = os.environ.get("SECRET_KEY", "").strip()
    if env_key:
        return env_key

    # Persist a generated secret next to the SQLite database so sessions survive restarts
    if database_uri.startswith("sqlite:///") and database_uri != "sqlite:///:memory:":
        db_file = Path(database_uri[len("sqlite:///"):])
        key_file = db_file.parent / ".secret_key"
        try:
            db_file.parent.mkdir(parents=True, exist_ok=True)
            if key_file.exists():
                existing = key_file.read_text(encoding="utf-8").strip()
                if existing:
                    return existing
            generated = secrets.token_hex(32)
            key_file.write_text(generated, encoding="utf-8")
            try:
                os.chmod(key_file, 0o600)
            except OSError:
                pass
            return generated
        except OSError:
            pass

    return secrets.token_hex(32)


class Config:
    YOUTUBE_API_KEY = os.environ.get("YOUTUBE_API_KEY", "").strip()
    FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000").strip()
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL", f"sqlite:///{(BASE_DIR / 'data' / 'learntrack.db').as_posix()}"
    )
    SECRET_KEY = _load_or_create_secret_key(SQLALCHEMY_DATABASE_URI)
    SESSION_COOKIE_NAME = "learntrack_session"
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.environ.get("SESSION_COOKIE_SECURE", "0") == "1"
    PERMANENT_SESSION_LIFETIME = timedelta(days=30)

    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "connect_args": {
            "timeout": 30,
            "check_same_thread": False,
        }
    }
    MAX_NOTE_SIZE_BYTES = int(os.environ.get("MAX_NOTE_SIZE_BYTES", str(2 * 1024 * 1024)))
    MAX_CONTENT_LENGTH = int(os.environ.get("MAX_CONTENT_LENGTH", str(50 * 1024 * 1024)))
    YOUTUBE_REQUEST_TIMEOUT = int(os.environ.get("YOUTUBE_REQUEST_TIMEOUT", "15"))
    YOUTUBE_API_BASE_URL = "https://www.googleapis.com/youtube/v3"


class TestConfig(Config):
    TESTING = True
    SECRET_KEY = "test-secret-key-for-pytest"
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    YOUTUBE_API_KEY = "test-api-key"
    FRONTEND_ORIGIN = "http://localhost:3000"
