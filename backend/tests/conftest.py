import sys
from pathlib import Path
from types import SimpleNamespace

import mongomock
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import database  # noqa: E402
import main  # noqa: E402
from config import get_settings  # noqa: E402


@pytest.fixture()
def test_env(tmp_path):
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    settings = get_settings()
    original_upload = settings.UPLOAD_DIR
    original_gemini = settings.GEMINI_API_KEY
    original_groq = settings.GROQ_API_KEY
    original_provider = settings.AI_PROVIDER
    original_db = database.mongo_db
    original_client = main.client
    settings.UPLOAD_DIR = str(upload_dir)

    mock_client = mongomock.MongoClient()
    database.mongo_db = mock_client["invoicepilot_test"]
    main.client = SimpleNamespace(
        admin=SimpleNamespace(command=lambda command: {"ok": 1})
    )

    def override_get_db():
        yield database.DocumentSession()

    main.app.dependency_overrides[database.get_db] = override_get_db

    try:
        with TestClient(main.app) as client:
            yield client, database.DocumentSession, upload_dir
    finally:
        main.app.dependency_overrides.clear()
        settings.UPLOAD_DIR = original_upload
        settings.GEMINI_API_KEY = original_gemini
        settings.GROQ_API_KEY = original_groq
        settings.AI_PROVIDER = original_provider
        database.mongo_db = original_db
        main.client = original_client
        mock_client.close()
