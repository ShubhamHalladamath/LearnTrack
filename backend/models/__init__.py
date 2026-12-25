from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import event
from sqlalchemy.engine import Engine

db = SQLAlchemy()


def utcnow():
    return datetime.now(timezone.utc)


def configure_sqlite_pragmas(app):
    """Enable SQLite foreign keys, WAL mode, and busy timeout on every connection."""
    with app.app_context():
        @event.listens_for(db.engine, "connect")
        def set_sqlite_pragma(dbapi_connection, connection_record):
            if db.engine.dialect.name != "sqlite":
                return
            cursor = dbapi_connection.cursor()
            try:
                cursor.execute("PRAGMA foreign_keys = ON")
                cursor.execute("PRAGMA busy_timeout = 5000")
                # WAL mode is skipped gracefully on :memory: databases
                cursor.execute("PRAGMA journal_mode = WAL")
                cursor.execute("PRAGMA synchronous = NORMAL")
            finally:
                cursor.close()


from .user import User  # noqa: E402, F401
from .playlist import Playlist  # noqa: E402, F401
from .video import Video  # noqa: E402, F401
from .progress import VideoProgress  # noqa: E402, F401
from .note import VideoNote  # noqa: E402, F401
