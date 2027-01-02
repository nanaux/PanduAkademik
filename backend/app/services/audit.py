import json
from typing import Any
from sqlalchemy.orm import Session

from app.models import AdminActivityLog, User


def log_admin_activity(
    db: Session,
    user: User | int | None,
    action: str,
    entity_type: str,
    entity_id: int | str | None = None,
    details: Any = None,
) -> AdminActivityLog | None:
    """Catat aktivitas penting admin ke tabel audit log.

    Args:
        db: Sesi database SQLAlchemy
        user: Model User atau user_id (int) dari admin yang melakukan tindakan
        action: Jenis aksi (misal "UPLOAD_DOKUMEN", "UBAH_STATUS_DOKUMEN", "LOGIN")
        entity_type: Tipe entitas (misal "document", "event", "faq", "user")
        entity_id: ID dari entitas terkait (int atau str, opsional)
        details: Ringkasan keterangan, judul, atau data JSON perubahan
    """
    if not user:
        return None
    actor = user if isinstance(user, User) else db.get(User, user)
    uid = actor.id if actor else (user if isinstance(user, int) else None)
    if isinstance(details, (dict, list)):
        det_str = json.dumps(details, ensure_ascii=False)
    else:
        det_str = str(details) if details is not None else None

    log_entry = AdminActivityLog(
        user_id=uid,
        actor_name=actor.name if actor else None,
        actor_email=actor.email if actor else None,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=det_str,
    )
    db.add(log_entry)
    db.commit()
    return log_entry

