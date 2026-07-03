from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_reviewer
from app.models.user import User, UserRole

router = APIRouter(prefix="/users", tags=["users"])


class CandidateOut(BaseModel):
    id: int
    name: str
    email: str

    model_config = {"from_attributes": True}


@router.get("/candidates", response_model=list[CandidateOut])
def list_candidates(
    db: Session = Depends(get_db),
    _: User = Depends(require_reviewer),
):
    return db.query(User).filter(User.role == UserRole.candidate).order_by(User.name).all()
