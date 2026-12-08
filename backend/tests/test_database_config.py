import pytest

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
