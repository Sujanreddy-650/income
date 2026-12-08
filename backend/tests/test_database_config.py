import pytest

from config import Settings
from database import normalize_database_url


@pytest.mark.parametrize(
    ("database_url", "expected"),
    [
        (
            "postgres://user:pass@db.example.com:5432/invoicepilot",
            "postgresql+psycopg://user:pass@db.example.com:5432/invoicepilot",
        ),
        (
            "postgresql://user:pass@db.example.com:5432/invoicepilot",
            "postgresql+psycopg://user:pass@db.example.com:5432/invoicepilot",
        ),
        ("sqlite:///./invoicepilot.db", "sqlite:///./invoicepilot.db"),
    ],
)
def test_normalize_database_url(database_url, expected):
    assert normalize_database_url(database_url) == expected


def test_production_settings_use_tmp_for_default_storage():
    settings = Settings(_env_file=None, APP_ENV="production")

    assert settings.DATABASE_URL == "sqlite:////tmp/invoicepilot.db"
    assert settings.UPLOAD_DIR == "/tmp/invoicepilot_uploads"


def test_production_settings_move_relative_storage_paths_to_tmp():
    settings = Settings(
        _env_file=None,
        APP_ENV="production",
        DATABASE_URL="sqlite:///./invoicepilot.db",
        UPLOAD_DIR="./uploads",
    )

    assert settings.DATABASE_URL == "sqlite:////tmp/invoicepilot.db"
    assert settings.UPLOAD_DIR == "/tmp/invoicepilot_uploads"
