from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from jose import jwt
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user
from app.limiter import limiter
from app.models.session import InterviewSession, SessionStatus
from app.models.user import User, UserRole

router = APIRouter(prefix="/auth", tags=["auth"])
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class RegisterRequest(BaseModel):
    name: str = Field(..., max_length=255)
    email: EmailStr
    password: str
    role: UserRole = UserRole.candidate

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        errors = []
        if len(v) < 8:
            errors.append("at least 8 characters")
        if not any(c.isupper() for c in v):
            errors.append("one uppercase letter")
        if not any(c.islower() for c in v):
            errors.append("one lowercase letter")
        if not any(c.isdigit() for c in v):
            errors.append("one digit")
        if errors:
            raise ValueError("Password must contain: " + ", ".join(errors))
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    name: str
    user_id: int


class InviteClaimResponse(TokenResponse):
    session_id: int
    interview_title: str


class MeResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str


def _create_token(user_id: int, expires_delta: timedelta) -> str:
    expire = datetime.utcnow() + expires_delta
    return jwt.encode({"sub": str(user_id), "exp": expire}, settings.SECRET_KEY, algorithm="HS256")


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
def register(request: Request, body: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(
        name=body.name,
        email=body.email,
        password_hash=pwd_context.hash(body.password),
        role=body.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = _create_token(user.id, timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    return TokenResponse(access_token=token, role=user.role, name=user.name, user_id=user.id)


@router.post("/login", response_model=TokenResponse)
@limiter.limit("5/minute")
def login(request: Request, body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not pwd_context.verify(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = _create_token(user.id, timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    return TokenResponse(access_token=token, role=user.role, name=user.name, user_id=user.id)


@router.get("/validate-invite/{token}")
def validate_invite(token: str, db: Session = Depends(get_db)):
    session = db.query(InterviewSession).filter(InterviewSession.invite_token == token).first()
    if not session:
        raise HTTPException(status_code=404, detail="Invalid invite link")
    if session.invite_expires_at and session.invite_expires_at < datetime.utcnow():
        raise HTTPException(status_code=410, detail="This invite link has expired")
    if session.status == SessionStatus.completed:
        raise HTTPException(status_code=409, detail="This interview has already been completed")
    candidate = db.query(User).filter(User.id == session.candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate record not found")
    return {"interview_title": session.interview.title, "candidate_name": candidate.name}


@router.post("/claim-invite/{token}", response_model=InviteClaimResponse)
@limiter.limit("10/minute")
def claim_invite(request: Request, token: str, db: Session = Depends(get_db)):
    session = db.query(InterviewSession).filter(InterviewSession.invite_token == token).first()
    if not session:
        raise HTTPException(status_code=404, detail="Invalid invite link")
    if session.invite_expires_at and session.invite_expires_at < datetime.utcnow():
        raise HTTPException(status_code=410, detail="This invite link has expired")
    if session.status == SessionStatus.completed:
        raise HTTPException(status_code=409, detail="This interview has already been completed")
    candidate = db.query(User).filter(User.id == session.candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate record not found")
    access_token = _create_token(candidate.id, timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    return InviteClaimResponse(
        access_token=access_token,
        role=candidate.role.value,
        name=candidate.name,
        user_id=candidate.id,
        session_id=session.id,
        interview_title=session.interview.title,
    )


@router.post("/media-token")
def issue_media_token(current_user: User = Depends(get_current_user)):
    """Issue a 60-second short-lived token for media endpoints (TTS, snapshots).
    The full long-lived JWT never appears in URLs — only this token does."""
    expire = datetime.utcnow() + timedelta(seconds=60)
    token = jwt.encode(
        {"sub": str(current_user.id), "exp": expire, "purpose": "media"},
        settings.SECRET_KEY,
        algorithm="HS256",
    )
    return {"media_token": token, "expires_in": 60}


@router.get("/me", response_model=MeResponse)
def me(current_user: User = Depends(get_current_user)):
    return MeResponse(
        id=current_user.id,
        name=current_user.name,
        email=current_user.email,
        role=current_user.role.value,
    )
