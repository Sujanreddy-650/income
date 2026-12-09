from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from models.user import User
from services.ai_service import ai_service, AIServiceError
from utils.security import get_current_user

router = APIRouter(prefix="/api/ai", tags=["AI Configuration"])


class ProviderUpdatePayload(BaseModel):
    provider: str


@router.get("/status")
def get_ai_status(current_user: User = Depends(get_current_user)):
    status_data = ai_service.get_status()
    status_data["user_preferred_provider"] = current_user.preferred_ai_provider
    return status_data


@router.put("/provider")
def switch_ai_provider(
    payload: ProviderUpdatePayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        chosen = ai_service.set_runtime_provider(payload.provider)
    except AIServiceError as exc:
        from fastapi import HTTPException

        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    current_user.preferred_ai_provider = chosen
    db.commit()
    db.refresh(current_user)

    status_data = ai_service.get_status()
    status_data["user_preferred_provider"] = current_user.preferred_ai_provider
    return status_data
