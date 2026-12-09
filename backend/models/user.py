from datetime import datetime, timezone

from database import DocumentModel, Field


class User(DocumentModel):
    collection = "users"
    fields = ("id", "email", "full_name", "company_name", "hashed_password", "is_active", "preferred_ai_provider", "created_at", "updated_at")
    id = Field()
    email = Field()
    full_name = Field()
    company_name = Field()
    hashed_password = Field()
    is_active = Field(default=True)
    preferred_ai_provider = Field(default="gemini")
    created_at = Field(default=lambda: datetime.now(timezone.utc))
    updated_at = Field(default=lambda: datetime.now(timezone.utc))
