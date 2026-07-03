import io
import json
import logging
import secrets
import uuid
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user, require_reviewer
from app.models.answer import Answer
from app.models.evaluation import Evaluation
from app.models.interview import Interview, Question
from app.models.session import InterviewSession, SessionStatus
from app.models.user import User, UserRole
from app.services.email import send_invite_email

router = APIRouter(prefix="/sessions", tags=["sessions"])


class SessionCreate(BaseModel):
    interview_id: int
    candidate_email: str = Field(..., max_length=255)
    candidate_name: str = Field(..., max_length=255)


class QuestionOut(BaseModel):
    id: int
    text: str
    order_index: int

    class Config:
        from_attributes = True


class AnswerOut(BaseModel):
    question_id: int
    transcript: str | None
    has_audio: bool = False

    class Config:
        from_attributes = True

    @classmethod
    def from_answer(cls, answer) -> "AnswerOut":
        return cls(
            question_id=answer.question_id,
            transcript=answer.transcript,
            has_audio=bool(answer.audio_path),
        )


class SessionOut(BaseModel):
    id: int
    interview_id: int
    candidate_id: int
    status: str
    created_at: datetime
    completed_at: datetime | None
    interview_title: str
    candidate_name: str
    candidate_email: str
    question_count: int
    invite_url: str | None = None
    invite_expires_at: datetime | None = None

    class Config:
        from_attributes = True


class SessionDetailOut(SessionOut):
    job_description: str
    questions: list[QuestionOut]
    answers: list[AnswerOut]
    has_resume: bool = False
    resume_text: str | None = None
    focus_events: str | None = None


def _session_out(db: Session, session: InterviewSession) -> SessionOut:
    interview = db.query(Interview).filter(Interview.id == session.interview_id).first()
    candidate = db.query(User).filter(User.id == session.candidate_id).first()
    question_count = db.query(Question).filter(Question.interview_id == session.interview_id).count()
    invite_url = (
        f"{settings.APP_BASE_URL}/invite/{session.invite_token}"
        if session.invite_token else None
    )
    return SessionOut(
        id=session.id,
        interview_id=session.interview_id,
        candidate_id=session.candidate_id,
        status=session.status.value if hasattr(session.status, "value") else session.status,
        created_at=session.created_at,
        completed_at=session.completed_at,
        interview_title=interview.title if interview else f"Interview #{session.interview_id}",
        candidate_name=candidate.name if candidate else f"Candidate {session.candidate_id}",
        candidate_email=candidate.email if candidate else "",
        question_count=question_count,
        invite_url=invite_url,
        invite_expires_at=session.invite_expires_at,
    )


@router.post("", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def create_session(
    body: SessionCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    _: User = Depends(require_reviewer),
):
    interview = db.query(Interview).filter(Interview.id == body.interview_id).first()
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")

    candidate = db.query(User).filter(
        User.email == body.candidate_email,
        User.role == UserRole.candidate,
    ).first()
    if not candidate:
        candidate = User(
            email=body.candidate_email,
            name=body.candidate_name,
            password_hash="!",
            role=UserRole.candidate,
        )
        db.add(candidate)
        db.flush()

    token = secrets.token_urlsafe(32)
    expires = datetime.utcnow() + timedelta(days=7)

    session = InterviewSession(
        interview_id=body.interview_id,
        candidate_id=candidate.id,
        invite_token=token,
        invite_expires_at=expires,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    invite_url = f"{settings.APP_BASE_URL}/invite/{token}"
    background_tasks.add_task(
        send_invite_email,
        body.candidate_email,
        body.candidate_name,
        interview.title,
        invite_url,
    )

    out = _session_out(db, session)
    out.invite_url = invite_url
    return out


@router.get("", response_model=list[SessionOut])
def list_sessions(db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    sessions = db.query(InterviewSession).order_by(InterviewSession.created_at.desc()).all()
    return [_session_out(db, session) for session in sessions]



@router.get("/compare", response_model=list[dict])
def compare_sessions(
    question_id: int = Query(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_reviewer),
):
    answers = db.query(Answer).filter(Answer.question_id == question_id).all()
    result = []
    for a in answers:
        session = db.query(InterviewSession).filter(InterviewSession.id == a.session_id).first()
        candidate = db.query(User).filter(User.id == session.candidate_id).first()
        eval_row = db.query(Evaluation).filter(
            Evaluation.session_id == a.session_id,
            Evaluation.question_id == question_id,
        ).first()
        result.append({
            "candidate_name": candidate.name,
            "candidate_id": candidate.id,
            "session_id": a.session_id,
            "transcript": a.transcript,
            "score": eval_row.score if eval_row else None,
            "reasoning": eval_row.reasoning if eval_row else None,
        })
    return result


@router.get("/{session_id}", response_model=SessionDetailOut)
def get_session(session_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if current_user.role == UserRole.candidate and session.candidate_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    interview = db.query(Interview).filter(Interview.id == session.interview_id).first()
    questions = db.query(Question).filter(Question.interview_id == interview.id).order_by(Question.order_index).all()
    answers = db.query(Answer).filter(Answer.session_id == session_id).all()
    return SessionDetailOut(
        id=session.id,
        interview_id=session.interview_id,
        candidate_id=session.candidate_id,
        status=session.status.value if hasattr(session.status, "value") else session.status,
        created_at=session.created_at,
        completed_at=session.completed_at,
        interview_title=interview.title,
        candidate_name=session.candidate.name,
        candidate_email=session.candidate.email,
        question_count=len(questions),
        job_description=interview.job_description,
        questions=[QuestionOut.model_validate(q) for q in questions],
        answers=[AnswerOut.from_answer(a) for a in answers],
        has_resume=bool(session.resume_text),
        resume_text=session.resume_text,
        focus_events=session.focus_events,
    )


@router.post("/{session_id}/resume")
async def upload_resume(
    session_id: int,
    file: UploadFile,
    db: Session = Depends(get_db),
    _: User = Depends(require_reviewer),
):
    from app.services import blob_storage

    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    from app.services.file_validation import validate_upload

    content = await file.read()
    filename = file.filename or "resume"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    validate_upload(content, ext if ext in {"pdf", "txt"} else "pdf", "resume")

    if ext == "pdf":
        try:
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(content))
            resume_text = "\n".join(
                page.extract_text() or "" for page in reader.pages
            ).strip()
        except Exception:
            raise HTTPException(status_code=422, detail="Could not extract text from PDF")
    elif ext in {"txt", "md"}:
        resume_text = content.decode("utf-8", errors="ignore").strip()
    else:
        raise HTTPException(status_code=415, detail="Unsupported file type. Upload a PDF or plain text file.")

    if not resume_text:
        raise HTTPException(status_code=422, detail="No text could be extracted from the file.")

    candidate = db.query(User).filter(User.id == session.candidate_id).first()
    candidate_dir = blob_storage.safe_name(candidate.name if candidate else "unknown")
    stored_path = blob_storage.upload("resume", f"{candidate_dir}/{uuid.uuid4()}.{ext}", content, "application/pdf" if ext == "pdf" else "text/plain")

    session.resume_path = stored_path
    session.resume_text = resume_text
    db.commit()

    return {"resume_text": resume_text, "char_count": len(resume_text)}


@router.post("/{session_id}/regenerate-invite", response_model=SessionOut)
def regenerate_invite(session_id: int, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.status == SessionStatus.completed:
        raise HTTPException(status_code=400, detail="Cannot regenerate invite for a completed interview")
    session.invite_token = secrets.token_urlsafe(32)
    session.invite_expires_at = datetime.utcnow() + timedelta(days=7)
    db.commit()
    db.refresh(session)
    return _session_out(db, session)


class ProctoringEvent(BaseModel):
    type: str  # "hide" | "show"
    ts: int    # Unix ms


class ProctoringBody(BaseModel):
    focus_events: list[ProctoringEvent]


@router.post("/{session_id}/proctoring", status_code=200)
def submit_proctoring(
    session_id: int,
    body: ProctoringBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.candidate_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    session.focus_events = json.dumps([e.model_dump() for e in body.focus_events])
    db.commit()
    return {"recorded": True}


@router.post("/{session_id}/start", response_model=SessionOut)
def start_session(session_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.candidate_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    if session.status != SessionStatus.pending:
        raise HTTPException(status_code=400, detail="Session already started")
    session.status = SessionStatus.in_progress
    db.commit()
    db.refresh(session)
    return _session_out(db, session)


@router.post("/{session_id}/submit", response_model=SessionOut)
def submit_session(session_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    from app.services import evaluator as eval_service

    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.candidate_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    if session.status == SessionStatus.completed:
        raise HTTPException(status_code=400, detail="Session already submitted")

    interview = db.query(Interview).filter(Interview.id == session.interview_id).first()
    answers = db.query(Answer).filter(Answer.session_id == session_id).all()

    scored_questions = []
    for answer in answers:
        question = db.query(Question).filter(Question.id == answer.question_id).first()
        transcript = (answer.transcript or "").strip()

        if not transcript:
            evaluation = Evaluation(
                session_id=session_id,
                question_id=answer.question_id,
                score=0,
                reasoning="No answer was provided — question was skipped or not recorded.",
                language_score=None,
                language_assessment=None,
                strengths=json.dumps([]),
                weaknesses=json.dumps(["Question was not answered"]),
            )
            db.add(evaluation)
            scored_questions.append({
                "question": question.text,
                "score": 0,
                "reasoning": "No answer provided — question was skipped.",
                "skipped": True,
            })
            continue

        result = eval_service.score_answer(
            job_title=interview.title,
            job_description=interview.job_description,
            question_text=question.text,
            transcript=transcript,
        )
        evaluation = Evaluation(
            session_id=session_id,
            question_id=answer.question_id,
            score=result.get("score"),
            reasoning=result.get("reasoning"),
            language_score=result.get("language_score"),
            language_assessment=result.get("language_assessment"),
            strengths=json.dumps(result.get("strengths") or []),
            weaknesses=json.dumps(result.get("weaknesses") or []),
        )
        db.add(evaluation)
        scored_questions.append({
            "question": question.text,
            "score": result.get("score"),
            "reasoning": result.get("reasoning"),
        })

    all_skipped = scored_questions and all(q.get("skipped") for q in scored_questions)
    if all_skipped or not scored_questions:
        overall = {
            "overall_fit": "not_a_fit",
            "executive_summary": "The candidate did not provide any answers during the interview.",
            "recommendation": "No answers were recorded. Do not advance.",
            "global_scores": None,
            "resume_alignment": None,
        }
    else:
        overall = eval_service.overall_fit(
            job_title=interview.title,
            job_description=interview.job_description,
            scored_questions=scored_questions,
        )

    resume_alignment_json = None
    if session.resume_text:
        try:
            ra = eval_service.resume_alignment_check(
                job_title=interview.title,
                job_description=interview.job_description,
                scored_questions=scored_questions,
                resume_text=session.resume_text,
            )
            resume_alignment_json = json.dumps(ra)
        except Exception:
            logger.warning("Resume alignment check failed for session %s", session_id)

    gs = overall.get("global_scores")
    db.add(Evaluation(
        session_id=session_id,
        question_id=None,
        overall_fit=overall.get("overall_fit"),
        recommendation=overall.get("recommendation"),
        resume_alignment=resume_alignment_json,
        executive_summary=overall.get("executive_summary"),
        global_scores=json.dumps(gs) if gs else None,
    ))

    session.status = SessionStatus.completed
    session.completed_at = datetime.utcnow()
    db.commit()
    db.refresh(session)
    return _session_out(db, session)
