import uuid

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_reviewer
from app.models.answer import Answer
from app.models.session import InterviewSession, SessionStatus
from app.models.user import User
from app.services import blob_storage, stt
from app.services.file_validation import validate_upload

router = APIRouter(prefix="/answers", tags=["answers"])


class TranscriptResponse(BaseModel):
    transcript: str
    answer_id: int


@router.post("/{session_id}/{question_id}", response_model=TranscriptResponse)
async def submit_answer(
    session_id: int,
    question_id: int,
    file: UploadFile,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.candidate_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    if session.status == SessionStatus.completed:
        raise HTTPException(status_code=400, detail="Session already submitted")

    audio_bytes = await file.read()
    validate_upload(audio_bytes, "webm", "audio")
    transcript_text = stt.transcribe(audio_bytes, filename=file.filename or "audio.webm")

    candidate_dir = blob_storage.safe_name(current_user.name)
    audio_path = blob_storage.upload("audio", f"{candidate_dir}/{uuid.uuid4()}.webm", audio_bytes, "audio/webm")

    existing = db.query(Answer).filter(
        Answer.session_id == session_id,
        Answer.question_id == question_id,
    ).first()
    if existing:
        existing.transcript = transcript_text
        existing.audio_path = audio_path
        db.commit()
        db.refresh(existing)
        return TranscriptResponse(transcript=transcript_text, answer_id=existing.id)

    answer = Answer(
        session_id=session_id,
        question_id=question_id,
        transcript=transcript_text,
        audio_path=audio_path,
    )
    db.add(answer)
    db.commit()
    db.refresh(answer)
    return TranscriptResponse(transcript=transcript_text, answer_id=answer.id)


@router.get("/{session_id}/{question_id}/audio-url")
def get_audio_url(
    session_id: int,
    question_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_reviewer),
):
    answer = db.query(Answer).filter(
        Answer.session_id == session_id,
        Answer.question_id == question_id,
    ).first()
    if not answer or not answer.audio_path:
        raise HTTPException(status_code=404, detail="Audio not found")
    return {"url": blob_storage.sas_url("audio", answer.audio_path)}
