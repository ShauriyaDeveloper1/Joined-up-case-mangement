import os
import tempfile
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.database.connection import Base, get_db
from app.database.models.user import Department
from app.main import app


@pytest.fixture(scope="session")
def test_db_engine():
    tmp_dir = tempfile.mkdtemp(prefix="onestory_test_")
    db_path = os.path.join(tmp_dir, "test.db")
    os.environ["UPLOAD_DIR"] = os.path.join(tmp_dir, "uploads")
    get_settings.cache_clear()

    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture()
def db_session(test_db_engine) -> Generator[Session, None, None]:
    TestingSessionLocal = sessionmaker(
        autocommit=False, autoflush=False, bind=test_db_engine, future=True
    )
    connection = test_db_engine.connect()
    transaction = connection.begin()
    session = TestingSessionLocal(bind=connection)

    yield session

    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def seeded_departments(db_session: Session):
    depts = [
        Department(name="Counselling", code="COUN", contact_email="counselling@uni.edu"),
        Department(name="Financial Aid", code="FINA", contact_email="finaid@uni.edu"),
        Department(name="Accommodation Services", code="ACCOM", contact_email="housing@uni.edu"),
    ]
    for d in depts:
        db_session.add(d)
    db_session.commit()
    for d in depts:
        db_session.refresh(d)
    return {d.code: d for d in depts}
