"""Isi awal Info Kampus dari unggahan Instagram (folder seed/info_kampus).

Format folder:
    seed/info_kampus/events.json      {"events": [{key, posted, poster, title, topic, kind, start_date, ...}]}
    seed/info_kampus/posters/*.jpg

Dipanggil otomatis saat backend menyala (sekali per entri). Entri yang sudah pernah diimpor dicatat di
storage/.seed_info_kampus.json, jadi info yang dihapus admin TIDAK muncul lagi saat server dinyalakan ulang.
Masa tayang tetap mengikuti aturan biasa: acara yang sudah lewat otomatis tidak ditawarkan ke mahasiswa.
"""
import hashlib
import json
import logging
import os
import shutil
import uuid
from datetime import datetime, time
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Event, EventStatus
from app.services import events as svc

log = logging.getLogger("pandu.seed")
DEFAULT_FOLDER = Path(__file__).resolve().parents[2] / "seed" / "info_kampus"
_MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def _marker_path() -> Path:
    return Path(get_settings().storage_dir) / ".seed_info_kampus.json"


def _load_marker() -> set[str]:
    try:
        return set(json.loads(_marker_path().read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return set()


def _save_marker(keys: set[str]) -> None:
    p = _marker_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(sorted(keys), ensure_ascii=False), encoding="utf-8")


def _sync_topics(db: Session, rows: list[dict], done: set[str]) -> None:
    """Entri yang topiknya direvisi (topic_rev) dan sudah pernah diimpor: perbarui topik info yang belum diubah admin."""
    revised = {r["key"]: r for r in rows if r.get("topic_rev") and r.get("key") in done}
    if not revised:
        return
    changed = False
    for ev in db.scalars(select(Event).where(Event.ai_status == "manual")).all():
        raw = ev.extracted or {}
        row = revised.get(raw.get("key"))
        if row and raw.get("topic_rev") != row["topic_rev"] and ev.topic == raw.get("topic"):
            ev.topic = row["topic"] if row["topic"] in svc.TOPICS else ev.topic
            ev.extracted = {**raw, "topic": ev.topic, "topic_rev": row["topic_rev"]}
            changed = True
    if changed:
        db.commit()


def import_seed(db: Session, folder: Path | str = DEFAULT_FOLDER, publish: bool = True) -> int:
    """Impor entri yang belum pernah diimpor. Mengembalikan jumlah info baru."""
    folder = Path(folder)
    meta = folder / "events.json"
    if not meta.is_file():
        return 0
    try:
        rows = json.loads(meta.read_text(encoding="utf-8")).get("events", [])
    except ValueError as e:
        log.warning("events.json tidak terbaca: %s", e)
        return 0
    done = _load_marker()
    s = get_settings()
    posters = Path(s.storage_dir) / "posters"
    added = 0
    _sync_topics(db, rows, done)
    for row in rows:
        key = row.get("key")
        if not key or key in done:
            continue
        path = mime = sha = None
        src = folder / row["poster"] if row.get("poster") else None
        if src and src.is_file():
            data = src.read_bytes()
            # sidik poster asli (sebelum dikompres ke WebP) supaya unggahan IG yang sama tetap terdeteksi ganda
            sha = row.get("poster_sha") or hashlib.sha256(data).hexdigest()
            if db.scalar(select(Event.id).where(Event.poster_sha256 == sha)):
                done.add(key)                      # poster yang sama sudah diunggah admin
                continue
            posters.mkdir(parents=True, exist_ok=True)
            path = str(posters / (uuid.uuid4().hex + src.suffix.lower()))
            shutil.copyfile(src, path)
            thumb = src.parent / "thumb" / src.name               # thumbnail siap pakai (lebih cepat dari membuat ulang)
            if thumb.is_file():
                from app.services.images import thumb_path
                shutil.copyfile(thumb, thumb_path(path))
            mime = _MIME.get(src.suffix.lower(), "image/jpeg")
        ev = Event(title="", poster_path=path, poster_sha256=sha, poster_type=mime,
                   source_url=svc._clean_url(row.get("source_url")),
                   status=EventStatus.PUBLISHED if publish else EventStatus.DRAFT)
        svc.apply_extraction(ev, row)
        ev.ai_status, ev.ai_note = "manual", "Diimpor dari unggahan Instagram; periksa ulang bila perlu."
        posted = svc._parse_date(row.get("posted"))
        if posted and publish:
            ev.published_at = svc.compose(posted, time(12, 0))
        elif publish:
            ev.published_at = datetime.now().astimezone()
        db.add(ev)
        done.add(key)
        added += 1
    if added:
        db.commit()
        log.info("Info Kampus: %d info dari Instagram diimpor.", added)
    _save_marker(done)
    return added


def import_on_startup(db: Session) -> None:
    if not get_settings().seed_info_kampus:
        return
    try:
        import_seed(db)
    except Exception:  # noqa: BLE001 - isi awal tidak boleh menghentikan server
        db.rollback()
        log.exception("Impor Info Kampus awal gagal")
