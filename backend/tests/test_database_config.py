import pytest

import certifi
import database
from config import Settings


def test_atlas_connection_uses_trusted_ca_bundle(monkeypatch):
    options = {}

    def fake_mongo_client(uri, **kwargs):
        options.update(kwargs)
        return object()

    monkeypatch.setattr(database.settings, "MONGODB_URI", "mongodb+srv://example.test")
    monkeypatch.setattr(database, "MongoClient", fake_mongo_client)

    database.LazyMongoClient()._get_client()

    assert options["tlsCAFile"] == certifi.where()


def test_local_mongodb_connection_does_not_enable_tls(monkeypatch):
    options = {}

    def fake_mongo_client(uri, **kwargs):
        options.update(kwargs)
        return object()

    monkeypatch.setattr(database.settings, "MONGODB_URI", "mongodb://localhost:27017")
    monkeypatch.setattr(database, "MongoClient", fake_mongo_client)

    database.LazyMongoClient()._get_client()

    assert "tlsCAFile" not in options


def test_development_settings_default_to_local_mongodb():
    settings = Settings(_env_file=None)
    assert settings.MONGODB_URI == "mongodb://localhost:27017"
    assert settings.MONGODB_DATABASE == "invoicepilot"


def test_production_settings_require_mongodb_uri():
    with pytest.raises(ValueError, match="MONGODB_URI must be configured"):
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
            MONGODB_URI="mongodb://localhost:27017",
        )


def test_production_settings_accept_configured_mongodb():
    settings = Settings(
        _env_file=None,
        APP_ENV="production",
        SECRET_KEY="a-production-secret-key-that-is-at-least-32-characters",
        MONGODB_URI="mongodb+srv://user:pass@example.mongodb.net/",
        MONGODB_DATABASE="invoicepilot",
    )

    assert settings.MONGODB_DATABASE == "invoicepilot"
