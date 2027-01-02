"""Info Kampus: poster (mis. dari Instagram UNP) atau teks berita/pengumuman.

Topik: akademik, maba, kkn, beasiswa, lomba (termasuk Dies Natalis), seminar, berita.
Alur admin: unggah foto poster / tempel teks -> AI membaca isinya -> admin memeriksa & mengubah -> Terbitkan.
Mahasiswa melihat info yang masih tayang (/api/events/latest, /upcoming), dan chat menjawab
"kapan seminar terdekat?", "siapa pemenang lomba Dies Natalis?", "kapan wawancara beasiswa?" dengan kartu poster.
"""
import hashlib
import logging
import os
import uuid
from datetime import date, datetime, time, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.i18n import get_lang, localize
from app.models import Event, EventStatus, User
from app.security import require_admin, require_info_admin
from app.services.audit import log_admin_activity
from app.services import events as svc
from app.services import stages as stg
from app.text import no_dash

router = APIRouter(prefix="/api/events", tags=["info kampus"])
log = logging.getLogger("pandu.events")
MB = 1024 * 1024

# byte awal berkas -> (media type, ekstensi)
_IMAGE_MAGIC = [
    (b"\xff\xd8\xff", "image/jpeg", ".jpg"),
    (b"\x89PNG\r\n\x1a\n", "image/png", ".png"),
    (b"RIFF", "image/webp", ".webp"),          # dicek juga 'WEBP' di byte 8-12
]


class EventOut(BaseModel):
    id: int
    title: str
    topic: str
    kind: str
    content: str | None
    summary: str | None                 # sesuai bahasa permintaan (jatuh ke Bahasa Indonesia)
    summary_id: str | None
    summary_en: str | None
    summary_zh: str | None
    start_at: datetime | None
    end_at: datetime | None
    start_date: str | None              # WIB, untuk form admin
    start_time: str | None
    end_date: str | None
    end_time: str | None
    all_day: bool
    when_text: str                      # "Kamis, 6 Nov 2026, 09.00 WIB" sesuai bahasa
    location: str | None
    mode: str
    organizer: str | None
    registration_url: str | None
    fee: str | None
    source_url: str | None
    poster_url: str | None
    poster_thumb_url: str | None = None   # WebP kecil untuk kartu
    status: str
    ai_status: str
    ai_note: str | None
    is_past: bool
    published_at: datetime | None
    expires_at: datetime | None
    expires_date: str | None            # WIB, diisi admin (kosong = otomatis)
    visible_until: datetime | None      # kapan berhenti tampil (otomatis atau expires_at)
    stage: str | None = None            # tahap (otomatis bila admin tidak mengisi)
    level: str | None = None            # tingkat prestasi
    program: str | None = None          # nama program (beasiswa) untuk linimasa
    stage_admin: str | None = None      # nilai yang diisi admin (kosong = otomatis)
    level_admin: str | None = None
    program_admin: str | None = None
    uploader_id: int | None = None
    uploader_name: str | None = None
    created_at: datetime
    updated_at: datetime


def to_out(ev: Event, lang: str | None = None) -> EventOut:
    lang = lang or get_lang()
    s, e = svc.to_wib(ev.start_at), svc.to_wib(ev.end_at)
    summary = {"en": ev.summary_en, "zh": ev.summary_zh}.get(lang) or ev.summary
    return EventOut(
        id=ev.id, title=no_dash(ev.title, title=True), topic=ev.topic, kind=ev.kind, content=no_dash(ev.content),
        summary=no_dash(summary), summary_id=no_dash(ev.summary), summary_en=no_dash(ev.summary_en),
        summary_zh=no_dash(ev.summary_zh),
        start_at=svc.aware(ev.start_at), end_at=svc.aware(ev.end_at),
        start_date=s.date().isoformat() if s else None,
        start_time=None if (not s or ev.all_day) else f"{s:%H:%M}",
        end_date=e.date().isoformat() if e else None, end_time=f"{e:%H:%M}" if e else None,
        all_day=ev.all_day, when_text=svc.format_when(ev, lang),
        location=ev.location, mode=ev.mode, organizer=ev.organizer, registration_url=ev.registration_url,
        fee=ev.fee, source_url=ev.source_url,
        poster_url=f"/api/events/{ev.id}/poster" if ev.poster_path else None,
        poster_thumb_url=f"/api/events/{ev.id}/poster?size=thumb" if ev.poster_path else None,
        status=ev.status.value, ai_status=ev.ai_status, ai_note=localize(ev.ai_note) if ev.ai_note else None, is_past=svc.is_past(ev),
        published_at=svc.aware(ev.published_at), expires_at=svc.aware(ev.expires_at),
        expires_date=svc.to_wib(ev.expires_at).date().isoformat() if ev.expires_at else None,
        visible_until=svc.visible_until(ev),
        stage=stg.stage_of(ev), level=stg.level_of(ev), program=stg.program_of(ev),
        stage_admin=ev.stage, level_admin=ev.level, program_admin=ev.program,
        uploader_id=ev.created_by,
        uploader_name=ev.uploader.name if ev.uploader else None,
        created_at=svc.aware(ev.created_at), updated_at=svc.aware(ev.updated_at))


def _get(db: Session, event_id: int) -> Event:
    ev = db.get(Event, event_id)
    if not ev:
        raise HTTPException(404, "Info tidak ditemukan")
    return ev


def read_poster(ev: Event, text: str | None = None) -> None:
    """Minta AI membaca poster (atau teks berita). Gagal tidak membatalkan unggahan: admin bisa mengisi manual."""
    from app.rag.providers import get_llm
    try:
        llm = get_llm()
        if ev.poster_path:
            with open(ev.poster_path, "rb") as f:
                raw = llm.read_poster(f.read(), ev.poster_type or "image/jpeg")
            if text and not raw.get("_note"):               # poster + teks keterangan: gabungkan isinya
                raw["content"] = "\n\n".join(x for x in (raw.get("content"), text) if x)
            elif text:
                raw.update({k: v for k, v in llm.read_text(text).items() if k != "_note"})
        else:
            raw = llm.read_text(text or ev.content or "")
        if raw.get("_note"):
            svc.apply_extraction(ev, raw)                    # isi yang bisa ditebak tanpa AI (judul, isi)
            ev.content = ev.content or text
            ev.ai_status, ev.ai_note = "manual", raw["_note"]
            return
        svc.apply_extraction(ev, raw)
        conf = raw.get("confidence")
        ev.ai_status = "selesai"
        ev.ai_note = ("Periksa ulang: AI kurang yakin dengan hasil bacaannya."
                      if isinstance(conf, (int, float)) and conf < 0.6 else None)
    except Exception as e:  # noqa: BLE001 - model/API bisa gagal dengan banyak cara
        log.warning("Gagal membaca poster #%s: %s", ev.id, e)
        ev.content = ev.content or text
        ev.ai_status, ev.ai_note = "gagal", "AI gagal membaca poster. Isi detail acara secara manual, atau coba Baca Ulang."


# ---------- Publik ----------

@router.get("/upcoming", response_model=list[EventOut])
def list_upcoming(limit: int = 24, kind: str | None = None, topic: str | None = None, db: Session = Depends(get_db)):
    """Info bertanggal yang belum lewat (seminar, lomba, wawancara, batas pendaftaran), terdekat dulu."""
    rows = svc.upcoming(db, kinds=(kind,) if kind else None, topics=(topic,) if topic else None)
    return [to_out(ev) for ev in rows[:max(1, min(limit, 100))]]


@router.get("/latest", response_model=list[EventOut])
def list_latest(limit: int = 24, topic: str | None = None, db: Session = Depends(get_db)):
    """Semua info yang masih tayang, terbaru dulu (berita, pengumuman, hasil, acara)."""
    rows = svc.latest(db, topics=(topic,) if topic else None)
    return [to_out(ev) for ev in rows[:max(1, min(limit, 100))]]


@router.get("/{event_id}", response_model=EventOut)
def get_public(event_id: int, db: Session = Depends(get_db)):
    """Satu info yang terbit (untuk tautan yang dibagikan, mis. /info?id=12)."""
    ev = _get(db, event_id)
    if ev.status != EventStatus.PUBLISHED:
        raise HTTPException(404, "Info tidak ditemukan")
    return to_out(ev)


@router.get("/{event_id}/poster")
def poster(event_id: int, token: str | None = None, size: str | None = None, db: Session = Depends(get_db)):
    """Poster yang terbit bisa dilihat siapa saja (dipakai <img>); draf hanya admin (token lewat query)."""
    ev = _get(db, event_id)
    if ev.status != EventStatus.PUBLISHED:
        if not token:
            raise HTTPException(404, "Info tidak ditemukan")
        require_admin(HTTPAuthorizationCredentials(scheme="Bearer", credentials=token), db)
    if not ev.poster_path or not os.path.exists(ev.poster_path):
        raise HTTPException(404, "Berkas tidak tersedia")
    if size == "thumb":                               # kartu: WebP kecil (+-30 KB) supaya hemat kuota HP
        from app.services.images import ensure_thumb
        tp = ensure_thumb(ev.poster_path)
        if tp:
            return FileResponse(tp, media_type="image/webp", headers={"Cache-Control": "public, max-age=604800"})
    return FileResponse(ev.poster_path, media_type=ev.poster_type or "image/jpeg",
                        headers={"Cache-Control": "public, max-age=86400"})


def _ics_text(v: str | None) -> str:
    return ((v or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
            .replace("\r", "").replace("\n", "\\n"))


def _fold(line: str) -> str:
    """Baris iCalendar maks. 75 byte; lanjutan diawali spasi."""
    out, cur = [], ""
    for ch in line:
        if len((cur + ch).encode("utf-8")) > 74:
            out.append(cur)
            cur = " " + ch
        else:
            cur += ch
    out.append(cur)
    return "\r\n".join(out)


@router.get("/{event_id}/calendar.ics")
def calendar_ics(event_id: int, db: Session = Depends(get_db)):
    """Berkas kalender (.ics) untuk Google Calendar, Outlook, kalender HP. Hanya info terbit yang bertanggal."""
    from datetime import timedelta
    from fastapi.responses import Response
    ev = _get(db, event_id)
    if ev.status != EventStatus.PUBLISHED or not ev.start_at:
        raise HTTPException(404, "Info ini tidak punya tanggal acara")
    start = svc.aware(ev.start_at)
    end = svc.aware(ev.end_at) if ev.end_at else None
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    if ev.all_day:
        d0 = svc.to_wib(start).date()
        d1 = (svc.to_wib(end).date() if end else d0) + timedelta(days=1)
        when = [f"DTSTART;VALUE=DATE:{d0:%Y%m%d}", f"DTEND;VALUE=DATE:{d1:%Y%m%d}"]
    else:
        end = end or start + timedelta(hours=2)
        when = [f"DTSTART:{start.astimezone(timezone.utc):%Y%m%dT%H%M%SZ}",
                f"DTEND:{end.astimezone(timezone.utc):%Y%m%dT%H%M%SZ}"]
    desc = "\n\n".join(x for x in (ev.summary, ev.registration_url and f"Pendaftaran: {ev.registration_url}",
                                   ev.source_url and f"Sumber: {ev.source_url}",
                                   "Dari Pandu - Pemandu Kampus UNP") if x)
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pandu UNP//Info Kampus//ID", "CALSCALE:GREGORIAN",
             "METHOD:PUBLISH", "BEGIN:VEVENT", f"UID:pandu-event-{ev.id}@pandu.unp", f"DTSTAMP:{stamp}", *when,
             f"SUMMARY:{_ics_text(no_dash(ev.title, title=True))}", f"DESCRIPTION:{_ics_text(desc)}"]
    if ev.location:
        lines.append(f"LOCATION:{_ics_text(ev.location)}")
    if ev.registration_url or ev.source_url:
        lines.append(f"URL:{ev.registration_url or ev.source_url}")
    lines += ["BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", f"DESCRIPTION:{_ics_text(ev.title)}", "END:VALARM",
              "END:VEVENT", "END:VCALENDAR"]
    body = "\r\n".join(_fold(x) for x in lines) + "\r\n"
    return Response(body, media_type="text/calendar; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="pandu-info-{ev.id}.ics"'})


# ---------- Admin ----------

@router.post("/ig-sync")
def ig_sync(db: Session = Depends(get_db), _: User = Depends(require_info_admin)):
    """Ambil sekarang: folder storage/ig_inbox + Instagram Graph API (bila dikonfigurasi). Hasilnya draf."""
    from app.services.ig_sync import run_all
    res = run_all(db)
    return {"inbox_added": res["inbox"]["added"], "inbox_skipped": res["inbox"]["skipped"],
            "graph_enabled": res["graph"]["enabled"], "graph_added": res["graph"].get("added", 0),
            "errors": res["graph"].get("errors", [])}


@router.get("", response_model=list[EventOut])
def list_all(status: str | None = None, when: str | None = None, topic: str | None = None,
             db: Session = Depends(get_db), _: User = Depends(require_admin)):
    rows = db.scalars(select(Event).order_by(Event.created_at.desc())).all()
    if topic:
        rows = [e for e in rows if e.topic == topic]
    if status:
        rows = [e for e in rows if e.status.value == status]
    if when == "upcoming":
        rows = [e for e in rows if not svc.is_past(e)]
    elif when == "past":
        rows = [e for e in rows if svc.is_past(e)]
    return [to_out(e) for e in rows]


@router.post("", response_model=EventOut, status_code=201)
async def create(file: UploadFile | None = File(None), text: str | None = Form(None),
                 source_url: str | None = Form(None), topic: str | None = Form(None),
                 db: Session = Depends(get_db), admin: User = Depends(require_info_admin)):
    """Info baru dari foto poster (file), teks berita/pengumuman (text), atau keduanya."""
    text = (text or "").strip()[:20000] or None
    if not file and not text:
        raise HTTPException(422, "Unggah foto poster atau tempel teks pengumuman")
    s = get_settings()
    path = sha = mime = None
    if file:
        limit = s.max_poster_mb * MB
        data = await file.read(limit + 1)
        if len(data) > limit:
            raise HTTPException(413, f"Ukuran berkas melebihi batas {s.max_poster_mb} MB")
        if not data:
            raise HTTPException(422, "Berkas kosong")
        kind = next(((m, ext) for magic, m, ext in _IMAGE_MAGIC
                     if data.startswith(magic) and (m != "image/webp" or data[8:12] == b"WEBP")), None)
        if not kind:
            raise HTTPException(415, "Poster harus berupa gambar JPG, PNG, atau WebP")
        sha = hashlib.sha256(data).hexdigest()
        dup = db.scalar(select(Event).where(Event.poster_sha256 == sha))
        if dup:
            raise HTTPException(409, f"Poster yang sama sudah diunggah sebagai info #{dup.id}")
        folder = os.path.join(s.storage_dir, "posters")
        os.makedirs(folder, exist_ok=True)
        path, mime = os.path.join(folder, uuid.uuid4().hex + kind[1]), kind[0]
        with open(path, "wb") as f:
            f.write(data)
    ev = Event(title="", poster_path=path, poster_sha256=sha, poster_type=mime,
               topic=topic if topic in svc.TOPICS else "berita", kind="berita" if not file else "seminar",
               source_url=svc._clean_url(source_url), status=EventStatus.DRAFT,
               created_by=admin.id)
    db.add(ev)
    db.commit()
    read_poster(ev, text)        # langsung dibaca supaya admin bisa memeriksa hasilnya di layar yang sama
    if topic in svc.TOPICS:      # topik yang dipilih admin menang atas tebakan AI
        ev.topic = topic
    db.commit()
    log_admin_activity(
        db, admin,
        action="BUAT_EVENT",
        entity_type="event",
        entity_id=ev.id,
        details=f"Membuat draf Info Kampus: {ev.title or '(tanpa judul)'}",
    )
    return to_out(ev)


@router.post("/{event_id}/read", response_model=EventOut)
def reread(event_id: int, db: Session = Depends(get_db), _: User = Depends(require_info_admin)):
    """Baca ulang poster. Field yang sudah diisi tetap; kosongkan dulu field yang ingin diganti AI."""
    ev = _get(db, event_id)
    read_poster(ev, None if ev.poster_path else ev.content)
    db.commit()
    return to_out(ev)


class EventPatch(BaseModel):
    title: str | None = Field(None, max_length=300)
    topic: str | None = None
    kind: str | None = None
    content: str | None = Field(None, max_length=20000)
    expires_date: date | None = None     # tampil sampai tanggal ini (null = otomatis)
    summary_id: str | None = None
    summary_en: str | None = None
    summary_zh: str | None = None
    start_date: date | None = None
    start_time: str | None = None        # "HH:MM" atau "" = sehari penuh
    end_date: date | None = None
    end_time: str | None = None
    location: str | None = Field(None, max_length=300)
    mode: str | None = None
    organizer: str | None = Field(None, max_length=300)
    registration_url: str | None = None
    fee: str | None = Field(None, max_length=120)
    source_url: str | None = None
    stage: str | None = None             # "" = otomatis
    level: str | None = None
    program: str | None = Field(None, max_length=200)


@router.patch("/{event_id}", response_model=EventOut)
def update(event_id: int, body: EventPatch, db: Session = Depends(get_db), _: User = Depends(require_info_admin)):
    ev = _get(db, event_id)
    data = body.model_dump(exclude_unset=True)
    for k in ("title", "location", "organizer", "fee"):
        if k in data:
            setattr(ev, k, (data[k] or "").strip() or (None if k != "title" else ""))
    for k, col in (("summary_id", "summary"), ("summary_en", "summary_en"), ("summary_zh", "summary_zh")):
        if k in data:
            setattr(ev, col, (data[k] or "").strip() or None)
    if "kind" in data and data["kind"] in svc.KINDS:
        ev.kind = data["kind"]
    if "topic" in data and data["topic"] in svc.TOPICS:
        ev.topic = data["topic"]
    if "content" in data:
        ev.content = (data["content"] or "").strip() or None
    if "stage" in data:
        v = (data["stage"] or "").strip()
        if v and v not in stg.STAGES.get(ev.topic, ()):
            raise HTTPException(422, "Tahap tidak sesuai dengan topik")
        ev.stage = v or None
    if "level" in data:
        v = (data["level"] or "").strip()
        if v and v not in stg.LEVELS:
            raise HTTPException(422, "Tingkat tidak dikenal")
        ev.level = v or None
    if "program" in data:
        ev.program = (data["program"] or "").strip() or None
    if "expires_date" in data:
        ev.expires_at = svc.compose(data["expires_date"], time(23, 59)) if data["expires_date"] else None
    if "mode" in data and data["mode"] in svc.MODES:
        ev.mode = data["mode"]
    for k in ("registration_url", "source_url"):
        if k in data:
            if data[k] and not svc._clean_url(data[k]):
                raise HTTPException(422, "Tautan harus diawali http:// atau https://")
            setattr(ev, k, svc._clean_url(data[k]))
    cur = svc.to_wib(ev.start_at)
    if "start_date" in data or "start_time" in data:
        d = data.get("start_date", cur.date() if cur else None)
        t_raw = data.get("start_time", None if (not cur or ev.all_day) else f"{cur:%H:%M}")
        t = svc._parse_time(t_raw) if t_raw else None
        if t_raw and not t:
            raise HTTPException(422, "Jam harus berformat HH:MM")
        ev.start_at, ev.all_day = svc.compose(d, t), t is None
    if "end_date" in data or "end_time" in data:
        start, cur_end = svc.to_wib(ev.start_at), svc.to_wib(ev.end_at)
        d = data["end_date"] if "end_date" in data else (cur_end.date() if cur_end else None)
        t_raw = data["end_time"] if "end_time" in data else (f"{cur_end:%H:%M}" if cur_end else None)
        t = svc._parse_time(t_raw) if t_raw else None
        if t_raw and not t:
            raise HTTPException(422, "Jam harus berformat HH:MM")
        if t and not d and start:
            d = start.date()                         # hanya jam selesai: hari yang sama dengan mulai
        ev.end_at = svc.compose(d, t or time(23, 59)) if d else None
    if ev.end_at and ev.start_at and svc.aware(ev.end_at) < svc.aware(ev.start_at):
        raise HTTPException(422, "Waktu selesai harus setelah waktu mulai")
    db.commit()
    return to_out(ev)


@router.post("/{event_id}/publish", response_model=EventOut)
def publish(event_id: int, db: Session = Depends(get_db), admin: User = Depends(require_info_admin)):
    ev = _get(db, event_id)
    dated = ev.kind in ("seminar", "webinar", "workshop", "kuliah_umum", "pelatihan", "wawancara")
    if not ev.title.strip() or (dated and not ev.start_at):
        raise HTTPException(409, "Lengkapi judul dan tanggal acara sebelum diterbitkan")
    ev.status = EventStatus.PUBLISHED
    ev.published_at = ev.published_at or datetime.now(timezone.utc)
    db.commit()
    log_admin_activity(
        db, admin,
        action="TERBITKAN_EVENT",
        entity_type="event",
        entity_id=ev.id,
        details=f"Menerbitkan Info Kampus: {ev.title}",
    )
    return to_out(ev)


@router.post("/{event_id}/unpublish", response_model=EventOut)
def unpublish(event_id: int, db: Session = Depends(get_db), admin: User = Depends(require_info_admin)):
    ev = _get(db, event_id)
    ev.status = EventStatus.ARCHIVED
    db.commit()
    log_admin_activity(
        db, admin,
        action="ARSIPKAN_EVENT",
        entity_type="event",
        entity_id=ev.id,
        details=f"Mengarsipkan Info Kampus: {ev.title}",
    )
    return to_out(ev)


@router.delete("/{event_id}", status_code=204)
def delete(event_id: int, db: Session = Depends(get_db), admin: User = Depends(require_info_admin)):
    ev = _get(db, event_id)
    ev_title = ev.title
    if ev.poster_path and os.path.exists(ev.poster_path):
        os.remove(ev.poster_path)
    db.delete(ev)
    db.commit()
    log_admin_activity(
        db, admin,
        action="HAPUS_EVENT",
        entity_type="event",
        entity_id=event_id,
        details=f"Menghapus Info Kampus: {ev_title}",
    )

