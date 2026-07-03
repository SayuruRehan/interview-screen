from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.models.user import User
from app.services import tts

router = APIRouter(prefix="/tts", tags=["tts"])


def _user_from_token(token: str) -> User:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        if payload.get("purpose") != "media":
            raise HTTPException(status_code=401, detail="Invalid token purpose")
        user_id = int(payload.get("sub"))
    except (JWTError, TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid token")
    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
    finally:
        db.close()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


@router.get("")
def get_tts(
    text: str = Query(..., min_length=1, max_length=4096),
    _token: str = Query(...),
):
    _user_from_token(_token)
    audio_bytes = tts.text_to_audio(text)
    return Response(content=audio_bytes, media_type="audio/mpeg")
