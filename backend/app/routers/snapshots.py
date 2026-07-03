import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_reviewer
from app.models.session import InterviewSession
from app.models.snapshot import Snapshot
from app.models.user import User
from app.services import blob_storage
from app.services.file_validation import validate_upload

router = APIRouter(prefix="/sessions", tags=["snapshots"])


class SnapshotOut(BaseModel):
    id: int
    session_id: int
    question_id: int | None
    captured_at: datetime

    class Config:
        from_attributes = True


@router.post("/{session_id}/snapshots", response_model=SnapshotOut, status_code=status.HTTP_201_CREATED)
async def upload_snapshot(
    session_id: int,
    file: UploadFile,
    question_id: int = Form(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.candidate_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    content = await file.read()
    validate_upload(content, "jpg", "snapshot")

    candidate_dir = blob_storage.safe_name(current_user.name)
    stored_path = blob_storage.upload("snapshot", f"{candidate_dir}/{uuid.uuid4()}.jpg", content, "image/jpeg")

    snap = Snapshot(
        session_id=session_id,
        question_id=question_id,
        image_path=stored_path,
    )
    db.add(snap)
    db.commit()
    db.refresh(snap)
    return snap


@router.get("/{session_id}/snapshots", response_model=list[SnapshotOut])
def list_snapshots(
    session_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_reviewer),
):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return db.query(Snapshot).filter(Snapshot.session_id == session_id).order_by(Snapshot.captured_at).all()


@router.get("/{session_id}/snapshots/{snapshot_id}")
def get_snapshot(
    session_id: int,
    snapshot_id: int,
    token: str = Query(...),
    db: Session = Depends(get_db),
):
    # Validate JWT manually so <img src> can embed token as query param
    from app.config import settings
    from app.models.user import UserRole
    from jose import JWTError, jwt

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        if payload.get("purpose") != "media":
            raise HTTPException(status_code=401, detail="Invalid token purpose")
        user_id = int(payload.get("sub"))
    except (JWTError, ValueError, TypeError):
        raise HTTPException(status_code=401, detail="Invalid token")

    user = db.query(User).filter(User.id == user_id).first()
    if not user or user.role != UserRole.reviewer:
        raise HTTPException(status_code=403, detail="Reviewer access required")

    snap = db.query(Snapshot).filter(
        Snapshot.id == snapshot_id,
        Snapshot.session_id == session_id,
    ).first()
    if not snap:
        raise HTTPException(status_code=404, detail="Snapshot not found")

    url = blob_storage.sas_url("snapshot", snap.image_path)
    return RedirectResponse(url, status_code=302)
