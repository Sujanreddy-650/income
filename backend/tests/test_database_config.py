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


def test_production_settings_require_database_url():
    with pytest.raises(ValueError, match="DATABASE_URL must be configured"):
        Settings(
            _env_file=None,
            APP_ENV="production",
            SECRET_KEY="a-production-secret-key-that-is-at-least-32-characters",
        )


def test_production_settings_require_unique_secret_key():
    with pytest.raises(ValueError, match="SECRET_KEY must be a unique value"):
        Settings(
            _env_file=None,
            APP_ENV="production",
            DATABASE_URL="postgresql://user:pass@db.example.com:5432/invoicepilot",
        )


def test_production_settings_reject_ephemeral_relative_sqlite_paths():
    with pytest.raises(ValueError, match="absolute path on durable storage"):
        Settings(
            _env_file=None,
            APP_ENV="production",
            SECRET_KEY="a-production-secret-key-that-is-at-least-32-characters",
            DATABASE_URL="sqlite:///./invoicepilot.db",
        )


def test_production_settings_accept_configured_postgres_database():
    settings = Settings(
        _env_file=None,
        APP_ENV="production",
        SECRET_KEY="a-production-secret-key-that-is-at-least-32-characters",
        DATABASE_URL="postgresql://user:pass@db.example.com:5432/invoicepilot",
    )

    assert (
        settings.DATABASE_URL
        == "postgresql://user:pass@db.example.com:5432/invoicepilot"
    )
