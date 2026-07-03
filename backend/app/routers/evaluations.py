import json
import logging

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_reviewer
from app.models.evaluation import Evaluation
from app.models.interview import Interview, Question
from app.models.session import InterviewSession
from app.models.user import User
from app.services import evaluator as eval_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/evaluations", tags=["evaluations"])


class EvaluationOut(BaseModel):
    id: int
    session_id: int
    question_id: int | None
    score: int | None
    reasoning: str | None
    overall_fit: str | None
    recommendation: str | None
    resume_alignment: str | None = None
    language_score: int | None = None
    language_assessment: str | None = None
    strengths: list[str] | None = None
    weaknesses: list[str] | None = None
    executive_summary: str | None = None
    global_scores: dict | None = None

    class Config:
        from_attributes = True

    @field_validator("strengths", "weaknesses", mode="before")
    @classmethod
    def _parse_json_list(cls, v):
        if isinstance(v, str):
            try:
                return json.loads(v)
            except Exception:
                return None
        return v

    @field_validator("global_scores", mode="before")
    @classmethod
    def _parse_json_dict(cls, v):
        if isinstance(v, str):
            try:
                return json.loads(v)
            except Exception:
                return None
        return v


@router.get("/{session_id}", response_model=list[EvaluationOut])
def get_evaluations(session_id: int, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    evals = db.query(Evaluation).filter(Evaluation.session_id == session_id).all()
    if not evals:
        raise HTTPException(status_code=404, detail="No evaluations found for this session")
    return evals


@router.post("/{session_id}/re-evaluate", response_model=list[EvaluationOut])
def re_evaluate(session_id: int, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    """Regenerate the overall fit, global scores, and resume alignment without changing per-question scores."""
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    interview = db.query(Interview).filter(Interview.id == session.interview_id).first()

    # Keep per-question evaluations intact — only delete the overall row
    db.query(Evaluation).filter(
        Evaluation.session_id == session_id,
        Evaluation.question_id == None,
    ).delete()

    # Rebuild scored_questions from existing per-question rows (no re-scoring)
    existing = db.query(Evaluation).filter(
        Evaluation.session_id == session_id,
        Evaluation.question_id != None,
    ).all()

    if not existing:
        raise HTTPException(
            status_code=400,
            detail="No per-question evaluations found. Submit the session first.",
        )

    scored_questions = []
    for ev in existing:
        question = db.query(Question).filter(Question.id == ev.question_id).first()
        entry = {
            "question": question.text if question else f"Question {ev.question_id}",
            "score": ev.score if ev.score is not None else 0,
            "reasoning": ev.reasoning or "",
        }
        if ev.score == 0 and not (ev.reasoning or "").strip():
            entry["skipped"] = True
        scored_questions.append(entry)

    all_skipped = scored_questions and all(q.get("skipped") for q in scored_questions)
    if all_skipped or not scored_questions:
        overall = {
            "overall_fit": "not_a_fit",
            "executive_summary": "The candidate did not provide any answers during the interview.",
            "recommendation": "No answers were recorded. Do not advance.",
            "global_scores": None,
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
    db.commit()

    return db.query(Evaluation).filter(Evaluation.session_id == session_id).all()


@router.get("/{session_id}/report")
def download_report(session_id: int, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    interview = db.query(Interview).filter(Interview.id == session.interview_id).first()
    evals = db.query(Evaluation).filter(Evaluation.session_id == session_id).all()
    questions = db.query(Question).filter(Question.interview_id == session.interview_id).order_by(Question.order_index).all()
    candidate = db.query(User).filter(User.id == session.candidate_id).first()

    if not evals:
        raise HTTPException(status_code=404, detail="No evaluations found — submit the session first")

    from app.services.report_generator import generate_evaluation_pdf
    pdf_bytes = generate_evaluation_pdf(session, interview, evals, questions, candidate)

    safe_name = (candidate.name if candidate else f"session_{session_id}").replace(" ", "_")
    filename = f"evaluation_{safe_name}_{session_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
