from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_reviewer
from app.models.answer import Answer
from app.models.evaluation import Evaluation
from app.models.interview import Interview, Question
from app.models.snapshot import Snapshot
from app.models.user import User

router = APIRouter(prefix="/interviews", tags=["interviews"])


class QuestionIn(BaseModel):
    text: str = Field(..., max_length=2000)
    order_index: int = 0


class InterviewCreate(BaseModel):
    title: str = Field(..., max_length=255)
    job_description: str = Field(..., max_length=10000)
    questions: list[QuestionIn] = []


class InterviewUpdate(BaseModel):
    title: str | None = Field(None, max_length=255)
    job_description: str | None = Field(None, max_length=10000)


class QuestionOut(BaseModel):
    id: int
    text: str
    order_index: int

    class Config:
        from_attributes = True


class InterviewOut(BaseModel):
    id: int
    title: str
    job_description: str
    created_by: int
    questions: list[QuestionOut] = []

    class Config:
        from_attributes = True


@router.get("", response_model=list[InterviewOut])
def list_interviews(db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    return db.query(Interview).all()


@router.post("", response_model=InterviewOut, status_code=status.HTTP_201_CREATED)
def create_interview(body: InterviewCreate, db: Session = Depends(get_db), current_user: User = Depends(require_reviewer)):
    interview = Interview(title=body.title, job_description=body.job_description, created_by=current_user.id)
    db.add(interview)
    db.flush()
    for q in body.questions:
        db.add(Question(interview_id=interview.id, text=q.text, order_index=q.order_index))
    db.commit()
    db.refresh(interview)
    return interview


@router.get("/{interview_id}", response_model=InterviewOut)
def get_interview(interview_id: int, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    interview = db.query(Interview).filter(Interview.id == interview_id).first()
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")
    return interview


@router.put("/{interview_id}", response_model=InterviewOut)
def update_interview(interview_id: int, body: InterviewUpdate, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    interview = db.query(Interview).filter(Interview.id == interview_id).first()
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")
    if body.title is not None:
        interview.title = body.title
    if body.job_description is not None:
        interview.job_description = body.job_description
    db.commit()
    db.refresh(interview)
    return interview


@router.put("/{interview_id}/questions")
def replace_questions(interview_id: int, questions: list[QuestionIn], db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    interview = db.query(Interview).filter(Interview.id == interview_id).first()
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")
    q_ids = [q.id for q in db.query(Question).filter(Question.interview_id == interview_id).all()]
    if q_ids:
        db.query(Snapshot).filter(Snapshot.question_id.in_(q_ids)).delete(synchronize_session=False)
        db.query(Evaluation).filter(Evaluation.question_id.in_(q_ids)).delete(synchronize_session=False)
        db.query(Answer).filter(Answer.question_id.in_(q_ids)).delete(synchronize_session=False)
    db.query(Question).filter(Question.interview_id == interview_id).delete()
    for q in questions:
        db.add(Question(interview_id=interview_id, text=q.text, order_index=q.order_index))
    db.commit()
    db.refresh(interview)
    return interview
