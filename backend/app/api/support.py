"""Hubungi admin: laporan kendala pengguna.

Mahasiswa (atau tamu, dengan kontak) mengirim laporan dari halaman Bantuan atau tombol "Laporkan jawaban ini"
di chat. Admin melihat, membalas, dan menandai status di Admin -> Laporan. Balasan admin muncul di halaman
Bantuan pengguna dan di lonceng notifikasinya.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import SupportTicket, User
from app.ratelimit import _check, _client_ip
from app.security import _user_from_token, bearer, require_admin, require_info_admin, require_user

router = APIRouter(prefix="/api/support", tags=["hubungi admin"])
CATEGORIES = ("error", "jawaban", "info", "akun", "lainnya")
STATUSES = ("baru", "diproses", "selesai")


def support_limit(request: Request):
    """Maks. 5 laporan per 15 menit per alamat (cegah spam)."""
    _check(f"support:{_client_ip(request)}", 5, 900)


class TicketIn(BaseModel):
    category: str = "lainnya"
    message: str = Field(min_length=10, max_length=4000)
    contact: str | None = Field(None, max_length=200)
    context: dict | None = None        # {"page": "/assistant", "question": "...", "log_id": 12, "event_id": 3}


class TicketPatch(BaseModel):
    status: str | None = None
    reply: str | None = Field(None, max_length=4000)


def _out(t: SupportTicket, user: User | None = None) -> dict:
    return {"id": t.id, "category": t.category, "message": t.message, "contact": t.contact,
            "context": t.context or {}, "status": t.status, "reply": t.reply,
            "replied_at": t.replied_at, "created_at": t.created_at, "updated_at": t.updated_at,
            **({"user": {"id": user.id, "name": user.name, "email": user.email}} if user else {})}


def _clean_context(ctx: dict | None) -> dict:
    ctx = ctx or {}
    out = {}
    for k, n in (("page", 200), ("question", 1000), ("answer", 2000)):
        if isinstance(ctx.get(k), str) and ctx[k].strip():
            out[k] = ctx[k].strip()[:n]
    for k in ("log_id", "event_id", "document_id"):
        if isinstance(ctx.get(k), int):
            out[k] = ctx[k]
    return out


@router.post("", status_code=201, dependencies=[Depends(support_limit)])
def create(body: TicketIn, db: Session = Depends(get_db),
           cred: HTTPAuthorizationCredentials | None = Depends(bearer)):
    user = _user_from_token(cred, db) if cred else None
    contact = (body.contact or "").strip() or None
    if not user and not contact:
        raise HTTPException(422, "Isi email atau nomor WhatsApp supaya admin bisa membalas")
    t = SupportTicket(user_id=user.id if user else None,
                      category=body.category if body.category in CATEGORIES else "lainnya",
                      message=body.message.strip(), contact=contact, context=_clean_context(body.context))
    db.add(t)
    db.commit()
    return _out(t)


@router.get("/mine")
def mine(db: Session = Depends(get_db), user: User = Depends(require_user)):
    rows = db.scalars(select(SupportTicket).where(SupportTicket.user_id == user.id)
                      .order_by(SupportTicket.created_at.desc()).limit(50))
    return [_out(t) for t in rows]


def wa_number(raw: str | None) -> str | None:
    """'0812-0000-000' / '+62 812...' -> '628120000000' (format wa.me)."""
    digits = "".join(ch for ch in (raw or "") if ch.isdigit())
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    return digits or None


@router.get("/contact")
def contact():
    """Kontak langsung admin/layanan akademik (diisi di .env)."""
    s = get_settings()
    return {"email": s.support_email or None, "whatsapp": wa_number(s.support_whatsapp), "office": s.support_office or None}


# ---------- Admin ----------

@router.get("")
def list_all(status: str | None = None, db: Session = Depends(get_db), _: User = Depends(require_info_admin)):
    q = select(SupportTicket, User).outerjoin(User, User.id == SupportTicket.user_id)
    if status in STATUSES:
        q = q.where(SupportTicket.status == status)
    rows = db.execute(q.order_by(SupportTicket.created_at.desc()).limit(300)).all()
    return [_out(t, u) for t, u in rows]


@router.get("/stats")
def stats(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    rows = dict(db.execute(select(SupportTicket.status, func.count()).group_by(SupportTicket.status)).all())
    return {s: rows.get(s, 0) for s in STATUSES}


@router.patch("/{ticket_id}")
def update(ticket_id: int, body: TicketPatch, db: Session = Depends(get_db), _: User = Depends(require_info_admin)):
    t = db.get(SupportTicket, ticket_id)
    if not t:
        raise HTTPException(404, "Laporan tidak ditemukan")
    data = body.model_dump(exclude_unset=True)
    if "reply" in data:
        reply = (data["reply"] or "").strip() or None
        if reply != t.reply:
            t.reply, t.replied_at = reply, datetime.now(timezone.utc) if reply else None
            if reply and t.status == "baru" and "status" not in data:
                t.status = "diproses"
    if "status" in data:
        if data["status"] not in STATUSES:
            raise HTTPException(422, "Status tidak dikenal")
        t.status = data["status"]
    db.commit()
    return _out(t)
