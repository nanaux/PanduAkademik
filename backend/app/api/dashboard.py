from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import DocStatus, Document, QueryLog, User
from app.security import require_admin

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def _p95(values):
    if not values:
        return None
    v = sorted(values)
    return v[min(len(v) - 1, int(round(0.95 * (len(v) - 1))))]


@router.get("/summary")
def summary(days: int = 30, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    logs = db.scalars(select(QueryLog).where(QueryLog.created_at >= since)).all()
    total = len(logs)
    refused = sum(1 for l in logs if l.refused)
    lat = [l.latency_ms for l in logs]
    docs = dict(db.execute(select(Document.status, func.count()).group_by(Document.status)).all())
    reasons: dict[str, int] = {}
    for l in logs:
        if l.refusal_reason:
            reasons[l.refusal_reason] = reasons.get(l.refusal_reason, 0) + 1
    cited: dict[str, int] = {}
    for l in logs:
        for c in l.citations or []:
            cited[c["document_name"]] = cited.get(c["document_name"], 0) + 1
    return {
        "period_days": days,
        "questions": total,
        "answered": total - refused,
        "refused": refused,
        "refusal_rate": round(refused / total, 3) if total else 0,
        "latency_p95_ms": _p95(lat),
        "under_5s_rate": round(sum(1 for x in lat if x < 5000) / total, 3) if total else None,
        "feedback_up": sum(1 for l in logs if l.feedback == 1),
        "feedback_down": sum(1 for l in logs if l.feedback == -1),
        "refusal_reasons": reasons,
        "top_documents": sorted(cited.items(), key=lambda x: -x[1])[:5],
        "documents": {s.value: docs.get(s, 0) for s in DocStatus},
    }


@router.get("/unanswered")
def unanswered(limit: int = 50, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    """Pertanyaan yang ditolak — bahan untuk menambah dokumen / set evaluasi."""
    rows = db.scalars(select(QueryLog).where(QueryLog.refused.is_(True))
                      .order_by(QueryLog.created_at.desc()).limit(limit)).all()
    return [{"id": r.id, "question": r.question, "reason": r.refusal_reason,
             "top_similarity": r.top_similarity, "created_at": r.created_at} for r in rows]


@router.get("/logs")
def logs(limit: int = 100, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    rows = db.scalars(select(QueryLog).order_by(QueryLog.created_at.desc()).limit(limit)).all()
    return [{"id": r.id, "question": r.question, "answer": r.answer, "refused": r.refused,
             "citations": r.citations, "latency_ms": r.latency_ms, "feedback": r.feedback,
             "created_at": r.created_at} for r in rows]
