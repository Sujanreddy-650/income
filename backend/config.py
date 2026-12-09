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

    MONGODB_URI: str = ""
    MONGODB_DATABASE: str = "invoicepilot"
    UPLOAD_DIR: str = ""
    MAX_UPLOAD_SIZE_MB: int = 15

    AI_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    AI_TIMEOUT_SECONDS: int = 45

    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"
    RAG_VECTOR_DIMENSIONS: int = 768
    RAG_SCORE_THRESHOLD: float = 0.45
    RAG_INDEX_NAME: str = "project_knowledge_vector"
    RAG_COLLECTION: str = "project_knowledge"
    KNOWLEDGE_ADMIN_KEY: str = ""
    CHAT_RATE_LIMIT_PER_MINUTE: int = 20

    TESSERACT_CMD: str = ""
    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,https://incomeai.vercel.app"
    )

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def configure_storage_defaults(self):
        production = self.APP_ENV.strip().lower() == "production"

        if production:
            if (
                not self.SECRET_KEY.strip()
                or len(self.SECRET_KEY) < 32
                or self.SECRET_KEY == "invoicepilot-dev-secret-key-change-in-production-32chars"
            ):
                raise ValueError(
                    "SECRET_KEY must be a unique value of at least 32 characters in production."
                )
            if not self.MONGODB_URI.strip():
                raise ValueError("MONGODB_URI must be configured in production.")
        elif not self.MONGODB_URI.strip():
            self.MONGODB_URI = "mongodb://localhost:27017"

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
