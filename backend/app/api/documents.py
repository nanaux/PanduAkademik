import hashlib
import os
import uuid
from datetime import date, datetime, timezone

from fastapi import (APIRouter, BackgroundTasks, Depends, File, Form, HTTPException,
                     UploadFile)
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal, get_db
from app.models import Chunk, DocStatus, DocType, Document, User
from app.rag.ingest import ingest_document
from app.schemas import DocumentOut, DocumentUpdate, StatusChange
from app.security import require_admin
from app.services.registry import expire_outdated, revoke_superseded

router = APIRouter(prefix="/api/documents", tags=["registri dokumen"])
MAX_BYTES = 10 * 1024 * 1024


def to_out(db: Session, d: Document) -> DocumentOut:
    out = DocumentOut.model_validate(d)
    out.chunk_count = db.scalar(select(func.count(Chunk.id)).where(Chunk.document_id == d.id)) or 0
    out.file_url = f"/api/documents/{d.id}/file" if d.file_path else None
    out.usable = d.is_usable()
    return out


def _get(db, doc_id) -> Document:
    d = db.get(Document, doc_id)
    if not d:
        raise HTTPException(404, "Dokumen tidak ditemukan")
    return d


def _validate_dates(doc_type, valid_from, valid_until):
    if doc_type == DocType.ANNOUNCEMENT and not valid_until:
        raise HTTPException(422, "Pengumuman wajib memiliki tanggal berakhir (valid_until)")
    if valid_from and valid_until and valid_until < valid_from:
        raise HTTPException(422, "valid_until harus setelah valid_from")


def _validate_skip(spec):
    from app.rag.ingest import parse_page_ranges
    try:
        parse_page_ranges(spec)
    except ValueError:
        raise HTTPException(422, 'skip_pages tidak valid. Contoh: "1-2,90-103"')


def _run_ingest(doc_id: int):
    db = SessionLocal()
    try:
        ingest_document(db, db.get(Document, doc_id))
    finally:
        db.close()


# ---------- Publik (mahasiswa): hanya dokumen yang boleh dipakai ----------
@router.get("/public", response_model=list[DocumentOut])
def list_public(db: Session = Depends(get_db)):
    docs = db.scalars(select(Document).where(Document.status == DocStatus.VERIFIED)
                      .order_by(Document.name)).all()
    return [to_out(db, d) for d in docs if d.is_usable()]


@router.get("/{doc_id}/file")
def get_file(doc_id: int, db: Session = Depends(get_db)):
    d = _get(db, doc_id)
    if not d.file_path or not d.is_usable():
        raise HTTPException(404, "Berkas tidak tersedia")
    return FileResponse(d.file_path, media_type="application/pdf", filename=f"{d.name}.pdf",
                        content_disposition_type="inline")


@router.get("/{doc_id}/admin-file")
def get_admin_file(doc_id: int, token: str, db: Session = Depends(get_db)):
    """Pratinjau PDF untuk admin (semua status). Token lewat query karena <iframe> tak bisa kirim header."""
    from fastapi.security import HTTPAuthorizationCredentials
    require_admin(HTTPAuthorizationCredentials(scheme="Bearer", credentials=token), db)
    d = _get(db, doc_id)
    if not d.file_path:
        raise HTTPException(404, "Berkas tidak tersedia")
    return FileResponse(d.file_path, media_type="application/pdf", content_disposition_type="inline")


# ---------- Admin: registri ----------
@router.get("", response_model=list[DocumentOut])
def list_docs(status: DocStatus | None = None, category: str | None = None, q: str | None = None,
              db: Session = Depends(get_db), _: User = Depends(require_admin)):
    stmt = select(Document).order_by(Document.updated_at.desc())
    if status:
        stmt = stmt.where(Document.status == status)
    if category:
        stmt = stmt.where(Document.category == category)
    if q:
        stmt = stmt.where(Document.name.ilike(f"%{q}%"))
    return [to_out(db, d) for d in db.scalars(stmt).all()]


@router.post("", response_model=DocumentOut, status_code=201)
async def create_doc(bg: BackgroundTasks,
                     file: UploadFile = File(...),
                     name: str = Form(...), category: str = Form("Umum"),
                     doc_number: str | None = Form(None), version: str = Form("V.1"),
                     year: int | None = Form(None), origin: str = Form("Fakultas Teknik"),
                     source_url: str | None = Form(None), description: str | None = Form(None),
                     doc_type: DocType = Form(DocType.REGULATION),
                     valid_from: date | None = Form(None), valid_until: date | None = Form(None),
                     supersedes_id: int | None = Form(None),
                     skip_pages: str | None = Form(None),
                     db: Session = Depends(get_db), _: User = Depends(require_admin)):
    _validate_dates(doc_type, valid_from, valid_until)
    _validate_skip(skip_pages)
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Ukuran berkas maksimal 10MB")
    if not data.startswith(b"%PDF"):
        raise HTTPException(415, "Berkas harus PDF")
    sha = hashlib.sha256(data).hexdigest()
    dup = db.scalar(select(Document).where(Document.file_sha256 == sha))
    if dup:
        raise HTTPException(409, f"Berkas yang sama sudah terdaftar sebagai dokumen #{dup.id}")
    storage = get_settings().storage_dir
    os.makedirs(storage, exist_ok=True)
    path = os.path.join(storage, f"{uuid.uuid4().hex}.pdf")
    with open(path, "wb") as f:
        f.write(data)
    d = Document(name=name, category=category, doc_number=doc_number, version=version, year=year,
                 origin=origin, source_url=source_url, description=description, doc_type=doc_type,
                 valid_from=valid_from, valid_until=valid_until, supersedes_id=supersedes_id, skip_pages=skip_pages,
                 file_path=path, file_sha256=sha, status=DocStatus.PENDING)
    db.add(d)
    db.commit()
    bg.add_task(_run_ingest, d.id)
    return to_out(db, d)


@router.get("/{doc_id}", response_model=DocumentOut)
def get_doc(doc_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return to_out(db, _get(db, doc_id))


@router.get("/{doc_id}/chunks")
def get_chunks(doc_id: int, page: int | None = None, db: Session = Depends(get_db),
               _: User = Depends(require_admin)):
    stmt = select(Chunk).where(Chunk.document_id == doc_id).order_by(Chunk.chunk_index)
    if page:
        stmt = stmt.where(Chunk.page == page)
    return [{"id": c.id, "index": c.chunk_index, "page": c.page, "section": c.section, "text": c.text}
            for c in db.scalars(stmt).all()]


@router.patch("/{doc_id}", response_model=DocumentOut)
def update_doc(doc_id: int, body: DocumentUpdate, db: Session = Depends(get_db),
               _: User = Depends(require_admin)):
    d = _get(db, doc_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(d, k, v)
    _validate_dates(d.doc_type, d.valid_from, d.valid_until)
    _validate_skip(d.skip_pages)
    db.commit()
    return to_out(db, d)


@router.post("/{doc_id}/verify", response_model=DocumentOut)
def verify_doc(doc_id: int, body: StatusChange | None = None, db: Session = Depends(get_db),
               admin: User = Depends(require_admin)):
    d = _get(db, doc_id)
    if d.ingest_status.value != "selesai":
        raise HTTPException(409, "Dokumen belum selesai diolah (ingest) — tidak bisa diverifikasi")
    if d.valid_until and d.valid_until < date.today():
        raise HTTPException(409, "Masa berlaku dokumen sudah lewat")
    d.status, d.verified_by = DocStatus.VERIFIED, admin.id
    d.verified_at = datetime.now(timezone.utc)
    d.status_note = body.note if body else None
    revoke_superseded(db, d)
    db.commit()
    return to_out(db, d)


@router.post("/{doc_id}/revoke", response_model=DocumentOut)
def revoke_doc(doc_id: int, body: StatusChange | None = None, db: Session = Depends(get_db),
               _: User = Depends(require_admin)):
    d = _get(db, doc_id)
    d.status, d.status_note = DocStatus.REVOKED, (body.note if body else "Dicabut oleh admin")
    db.commit()
    return to_out(db, d)


@router.post("/{doc_id}/reingest", response_model=DocumentOut)
def reingest(doc_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    d = _get(db, doc_id)
    if not d.file_path:
        raise HTTPException(409, "Dokumen tidak memiliki berkas")
    return to_out(db, ingest_document(db, d))


class OcrPages(BaseModel):
    pages: list[str]


@router.post("/{doc_id}/ocr-text", response_model=DocumentOut)
def ingest_ocr_text(doc_id: int, body: OcrPages, db: Session = Depends(get_db),
                    _: User = Depends(require_admin)):
    """Untuk PDF hasil pindai: modul OCR mengirim teks per halaman (index 0 = halaman 1)."""
    d = _get(db, doc_id)
    if not body.pages:
        raise HTTPException(422, "pages kosong")
    return to_out(db, ingest_document(db, d, pages=body.pages))


@router.delete("/{doc_id}", status_code=204)
def delete_doc(doc_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    d = _get(db, doc_id)
    if d.file_path and os.path.exists(d.file_path):
        os.remove(d.file_path)
    db.delete(d)
    db.commit()


@router.post("/maintenance/expire")
def run_expire(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return {"expired": expire_outdated(db)}
