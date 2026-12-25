import os
import sys
from pathlib import Path
import pytest

# Isolate tests from any root .env (e.g. Docker's sqlite:////data/learntrack.db)
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest"

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app
from config import TestConfig
from models import db


@pytest.fixture
def app(tmp_path):
    db_file = tmp_path / "test_learntrack.db"

    class LocalTestConfig(TestConfig):
        SQLALCHEMY_DATABASE_URI = f"sqlite:///{db_file.as_posix()}"

    application = create_app(LocalTestConfig)
    yield application
    with application.app_context():
        db.session.remove()
        db.engine.dispose()


@pytest.fixture
def anon_client(app):
    return app.test_client()


@pytest.fixture
def client(app):
    c = app.test_client()
    resp = c.post("/api/auth/register", json={"username": "learner", "password": "secretpassword"})
    assert resp.status_code == 201
    return c
