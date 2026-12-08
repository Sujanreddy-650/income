import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend directory is on sys.path
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from database import Base, get_db  # noqa: E402
from main import app  # noqa: E402
from config import get_settings  # noqa: E402


@pytest.fixture()
def test_env(tmp_path):
    db_path = tmp_path / "test_invoicepilot.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    settings = get_settings()
    orig_upload = settings.UPLOAD_DIR
    orig_gemini = settings.GEMINI_API_KEY
    orig_groq = settings.GROQ_API_KEY
    orig_provider = settings.AI_PROVIDER
    settings.UPLOAD_DIR = str(upload_dir)

    engine = create_engine(
        f"sqlite:///{db_path}", connect_args={"check_same_thread": False}
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        yield client, TestingSessionLocal, upload_dir

    app.dependency_overrides.clear()
    settings.UPLOAD_DIR = orig_upload
    settings.GEMINI_API_KEY = orig_gemini
    settings.GROQ_API_KEY = orig_groq
    settings.AI_PROVIDER = orig_provider
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
