"""
Data retention cleanup script. Run weekly via cron or manually.

Usage:
  python scripts/data_retention.py                         # normal cleanup
  python scripts/data_retention.py --delete-candidate x@y  # erase one candidate
"""
import argparse
import logging
import sys
from datetime import datetime, timedelta

sys.path.insert(0, "/app")  # Docker working directory

from app.database import SessionLocal
from app.models.answer import Answer
from app.models.evaluation import Evaluation
from app.models.session import InterviewSession, SessionStatus
from app.models.snapshot import Snapshot
from app.models.user import User, UserRole
from app.services import blob_storage

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("data_retention")

AUDIO_RETENTION_DAYS = 90
SNAPSHOT_RETENTION_DAYS = 90
RESUME_RETENTION_DAYS = 180
RECORD_RETENTION_DAYS = 365


def _delete_blob_safe(container: str, path: str | None) -> None:
    if not path:
        return
    try:
        blob_storage.delete(container, path)
    except Exception as e:
        log.warning("Could not delete blob %s/%s: %s", container, path, e)


def cleanup_old_blobs(db) -> None:
    now = datetime.utcnow()

    audio_cutoff = now - timedelta(days=AUDIO_RETENTION_DAYS)
    audio_answers = db.query(Answer).filter(
        Answer.audio_path.isnot(None),
        Answer.submitted_at < audio_cutoff,
    ).all()
    for a in audio_answers:
        _delete_blob_safe("audio", a.audio_path)
        a.audio_path = None
    log.info("Cleared %d audio blobs older than %d days", len(audio_answers), AUDIO_RETENTION_DAYS)

    snap_cutoff = now - timedelta(days=SNAPSHOT_RETENTION_DAYS)
    old_snaps = db.query(Snapshot).filter(Snapshot.captured_at < snap_cutoff).all()
    for s in old_snaps:
        _delete_blob_safe("snapshot", s.image_path)
        db.delete(s)
    log.info("Deleted %d snapshots older than %d days", len(old_snaps), SNAPSHOT_RETENTION_DAYS)

    resume_cutoff = now - timedelta(days=RESUME_RETENTION_DAYS)
    old_resumes = db.query(InterviewSession).filter(
        InterviewSession.resume_path.isnot(None),
        InterviewSession.created_at < resume_cutoff,
    ).all()
    for session in old_resumes:
        _delete_blob_safe("resume", session.resume_path)
        session.resume_path = None
        session.resume_text = None
    log.info("Cleared %d resume blobs older than %d days", len(old_resumes), RESUME_RETENTION_DAYS)

    db.commit()


def cleanup_old_records(db) -> None:
    cutoff = datetime.utcnow() - timedelta(days=RECORD_RETENTION_DAYS)
    old_sessions = db.query(InterviewSession).filter(
        InterviewSession.status == SessionStatus.completed,
        InterviewSession.completed_at < cutoff,
    ).all()

    for session in old_sessions:
        # cascade="all, delete-orphan" handles answers, evaluations, snapshots
        db.delete(session)

    log.info("Deleted %d sessions completed more than %d days ago", len(old_sessions), RECORD_RETENTION_DAYS)

    orphan_candidates = (
        db.query(User)
        .filter(User.role == UserRole.candidate)
        .filter(
            ~db.query(InterviewSession)
            .filter(InterviewSession.candidate_id == User.id)
            .exists()
        )
        .all()
    )
    for u in orphan_candidates:
        db.delete(u)
    log.info("Deleted %d orphaned candidate user records", len(orphan_candidates))

    db.commit()


def delete_candidate(db, email: str) -> None:
    user = db.query(User).filter(User.email == email, User.role == UserRole.candidate).first()
    if not user:
        log.warning("No candidate found with email: %s", email)
        return

    sessions = db.query(InterviewSession).filter(InterviewSession.candidate_id == user.id).all()
    for session in sessions:
        answers = db.query(Answer).filter(Answer.session_id == session.id).all()
        for a in answers:
            _delete_blob_safe("audio", a.audio_path)

        snaps = db.query(Snapshot).filter(Snapshot.session_id == session.id).all()
        for s in snaps:
            _delete_blob_safe("snapshot", s.image_path)

        _delete_blob_safe("resume", session.resume_path)
        db.delete(session)

    db.delete(user)
    db.commit()
    log.info("Erased all data for candidate: %s", email)


def main() -> None:
    parser = argparse.ArgumentParser(description="Data retention cleanup")
    parser.add_argument("--delete-candidate", metavar="EMAIL", help="Erase all data for a specific candidate")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        if args.delete_candidate:
            delete_candidate(db, args.delete_candidate)
        else:
            cleanup_old_blobs(db)
            cleanup_old_records(db)
            log.info("Retention cleanup complete")
    finally:
        db.close()


if __name__ == "__main__":
    main()
