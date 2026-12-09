from pathlib import Path
from functools import lru_cache
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent


class Settings(BaseSettings):
    APP_NAME: str = "InvoicePilot"
    APP_ENV: str = "development"
    SECRET_KEY: str = "invoicepilot-dev-secret-key-change-in-production-32chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    DATABASE_URL: str = ""
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 5
    UPLOAD_DIR: str = ""
    MAX_UPLOAD_SIZE_MB: int = 15

    AI_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    AI_TIMEOUT_SECONDS: int = 45

    TESSERACT_CMD: str = ""
    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,https://incomeai.vercel.app"
    )

    model_config = SettingsConfigDict(
        env_file=[str(ROOT_DIR / ".env"), str(BASE_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def configure_storage_defaults(self):
        production = self.APP_ENV.strip().lower() == "production"

        if not self.DATABASE_URL.strip():
            if production:
                raise ValueError(
                    "DATABASE_URL must be configured in production with durable storage."
                )
            else:
                self.DATABASE_URL = f"sqlite:///{(BASE_DIR / 'invoicepilot.db').as_posix()}"

        if production:
            if (
                not self.SECRET_KEY.strip()
                or len(self.SECRET_KEY) < 32
                or self.SECRET_KEY == "invoicepilot-dev-secret-key-change-in-production-32chars"
            ):
                raise ValueError(
                    "SECRET_KEY must be a unique value of at least 32 characters in production."
                )
            if self.DATABASE_URL.startswith("sqlite:///") and not self.DATABASE_URL.startswith(
                "sqlite:////"
            ):
                raise ValueError(
                    "Production SQLite DATABASE_URL must use an absolute path on durable storage."
                )

        if not self.UPLOAD_DIR.strip():
            self.UPLOAD_DIR = (
                "/tmp/invoicepilot_uploads"
                if production
                else str(BASE_DIR / "uploads")
            )
        elif production and not Path(self.UPLOAD_DIR).is_absolute():
            self.UPLOAD_DIR = "/tmp/invoicepilot_uploads"

        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
