from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AdminActivityLog, User
from app.security import require_admin, require_super_admin
from app.services.audit import log_admin_activity

router = APIRouter(prefix="/api/admin/activity-logs", tags=["log aktivitas admin"])

MIN_PURGE_DAYS = 7


class AdminActivityLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int | None = None
    user_name: str | None = None
    user_email: str | None = None
    user_role: str | None = None
    action: str
    entity_type: str
    entity_id: str | None = None
    details: str | None = None
    created_at: datetime


@router.get("", response_model=list[AdminActivityLogOut])
def get_activity_logs(
    user_id: int | None = Query(None, description="Filter berdasarkan user ID admin"),
    action: str | None = Query(None, description="Filter berdasarkan jenis action"),
    limit: int = Query(50, ge=1, le=200, description="Jumlah data maksimal"),
    offset: int = Query(0, ge=0, description="Offset data untuk pagination"),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Mengembalikan riwayat aktivitas admin dengan filter (user_id, action, limit, offset)."""
    stmt = select(AdminActivityLog).order_by(AdminActivityLog.created_at.desc(), AdminActivityLog.id.desc())
    if user_id is not None:
        stmt = stmt.where(AdminActivityLog.user_id == user_id)
    if action:
        stmt = stmt.where(AdminActivityLog.action == action)
    stmt = stmt.offset(offset).limit(limit)

    results = []
    for r in db.scalars(stmt).all():
        results.append(
            AdminActivityLogOut(
                id=r.id,
                user_id=r.user_id,
                # Bila akun adminnya sudah dihapus, pakai nama/email yang tersalin saat dicatat.
                user_name=(r.user.name if r.user else r.actor_name),
                user_email=(r.user.email if r.user else r.actor_email),
                user_role=(r.user.role if r.user else None),
                action=r.action,
                entity_type=r.entity_type,
                entity_id=r.entity_id,
                details=r.details,
                created_at=r.created_at,
            )
        )
    return results


@router.get("/count")
def count_activity_logs(
    older_than_days: int | None = Query(None, ge=1, description="Hitung juga log yang lebih tua dari N hari"),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Jumlah seluruh log tersimpan, tanggal log tertua, dan (opsional) berapa yang akan terhapus
    bila dibersihkan lebih tua dari N hari - dipakai untuk pratinjau sebelum menghapus."""
    total, oldest = db.execute(select(func.count(AdminActivityLog.id), func.min(AdminActivityLog.created_at))).one()
    out = {"total": total, "oldest": oldest}
    if older_than_days is not None:
        cutoff = datetime.now(timezone.utc) - timedelta(days=older_than_days)
        out["matching"] = db.scalar(select(func.count(AdminActivityLog.id)).where(AdminActivityLog.created_at < cutoff)) or 0
    return out


@router.delete("")
def purge_activity_logs(
    older_than_days: int = Query(..., ge=MIN_PURGE_DAYS, description="Hapus log yang lebih tua dari N hari (minimal 7)"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    """Bersihkan log lama (hanya Super Admin). Log dari 7 hari terakhir tidak bisa dihapus,
    dan tindakan pembersihan ini sendiri dicatat sebagai log baru."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=older_than_days)
    result = db.execute(delete(AdminActivityLog).where(AdminActivityLog.created_at < cutoff))
    db.commit()
    deleted = result.rowcount or 0
    log_admin_activity(
        db, current_user, action="BERSIHKAN_LOG", entity_type="log", entity_id=None,
        details=f"Membersihkan {deleted} log aktivitas yang lebih tua dari {older_than_days} hari",
    )
    return {"deleted": deleted, "older_than_days": older_than_days}


class DeleteSelectedIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500)


@router.post("/delete-selected")
def delete_selected_logs(
    body: DeleteSelectedIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    """Hapus log yang dipilih satu per satu (hanya Super Admin). Log yang usianya belum
    7 hari tidak ikut terhapus (dilewati) agar jejak audit terbaru tetap utuh."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=MIN_PURGE_DAYS)
    ids = list(set(body.ids))
    result = db.execute(delete(AdminActivityLog).where(
        AdminActivityLog.id.in_(ids), AdminActivityLog.created_at < cutoff))
    db.commit()
    deleted = result.rowcount or 0
    skipped = len(ids) - deleted
    log_admin_activity(
        db, current_user, action="BERSIHKAN_LOG", entity_type="log", entity_id=None,
        details=f"Menghapus {deleted} log aktivitas terpilih" + (f" ({skipped} dilewati karena belum berusia {MIN_PURGE_DAYS} hari atau sudah tidak ada)" if skipped else ""),
    )
    return {"deleted": deleted, "skipped": skipped}
