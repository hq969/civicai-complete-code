"""Shared Pytest fixtures with isolated SQLite test database."""

import os
import tempfile
from typing import Dict, Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings

# Capture any externally supplied or .env Gemini key without mutating env at import time
LIVE_GEMINI_API_KEY = (
    os.environ.get("GEMINI_API_KEY")
    or os.environ.get("GOOGLE_API_KEY")
    or Settings().effective_gemini_api_key
)
os.environ["ENVIRONMENT"] = "testing"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-for-automated-tests-only-32bytes"


@pytest.fixture(autouse=True)
def _isolate_gemini_env(monkeypatch, tmp_path):
    """Force deterministic fallback mode and isolated upload directory for unit/integration tests."""
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("GOOGLE_API_KEY", "")
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()

from app.core.constants import UserRole
from app.core.database import Base, get_db
from app.core.rate_limiter import api_rate_limiter, login_attempt_limiter
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.department import Department
from app.models.user import User
from app.services.seed_service import ensure_default_departments


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _rec):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    ensure_default_departments(db)
    try:
        yield db
    finally:
        db.close()
        engine.dispose()
        if os.path.exists(db_path):
            os.remove(db_path)


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def _override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    api_rate_limiter._events.clear()
    login_attempt_limiter._events.clear()

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


def create_user_in_db(
    db: Session,
    email: str,
    role: UserRole = UserRole.CITIZEN,
    department_name: str | None = None,
    password: str = "Password@123",
) -> User:
    dept_id = None
    if department_name:
        dept = db.query(Department).filter(Department.department_name == department_name).first()
        dept_id = dept.id if dept else None

    user = User(
        full_name=f"Test {role.value.title()}",
        email=email,
        phone="+919826112233",
        password_hash=hash_password(password),
        role=role.value,
        department_id=dept_id,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def auth_headers_for(user: User) -> Dict[str, str]:
    token = create_access_token(subject=str(user.id), role=user.role)
    return {"Authorization": f"Bearer {token}"}
