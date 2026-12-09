from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from database import client
import models  # noqa: F401
from routers import ai, analytics, auth, chat, invoices, reports

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    client.admin.command("ping")
    from database import mongo_db
    mongo_db.users.create_index("email", unique=True)
    mongo_db.invoices.create_index([("user_id", 1), ("created_at", -1)])
    mongo_db.chat_rate_limits.create_index([("user_id", 1), ("window", 1)], unique=True)
    mongo_db.chat_rate_limits.create_index("created_at", expireAfterSeconds=7200)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="AI-Powered Invoice & Expense Management Platform",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"^https://[A-Za-z0-9-]+\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(invoices.router)
app.include_router(analytics.router)
app.include_router(reports.router)
app.include_router(ai.router)
app.include_router(chat.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "ai_provider": settings.AI_PROVIDER,
    }
