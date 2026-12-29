"""Daftarkan + olah + verifikasi PDF awal. Pakai: python -m scripts.seed_documents <folder_pdf>
Contoh: python -m scripts.seed_documents ../JANGKAR/public/documents
CATATAN: verifikasi otomatis HANYA untuk dev. Di produksi, verifikasi dilakukan bagian akademik."""
import hashlib
import os
import shutil
import sys
import uuid
from datetime import datetime, timezone

from sqlalchemy import select

from app.config import get_settings
from app.db import SessionLocal
from app.main import init_db
from app.models import DocStatus, Document
from app.rag.ingest import ingest_document

META = {
    "Buku Panduan PKL.pdf": dict(name="Buku Panduan PKL", category="PKL", version="V.1.2", year=2026),
    "Pelaksanaan TA Mahasiswa UNP.pdf": dict(name="Pelaksanaan TA Mahasiswa UNP", category="Tugas Akhir",
                                             version="V.2.0", year=2025),
}


def main(folder: str, verify: bool = True):
    init_db()
    storage = get_settings().storage_dir
    os.makedirs(storage, exist_ok=True)
    with SessionLocal() as db:
        for fn in sorted(os.listdir(folder)):
            if not fn.lower().endswith(".pdf"):
                continue
            src = os.path.join(folder, fn)
            sha = hashlib.sha256(open(src, "rb").read()).hexdigest()
            if db.scalar(select(Document).where(Document.file_sha256 == sha)):
                print("lewati (sudah ada):", fn)
                continue
            dst = os.path.join(storage, f"{uuid.uuid4().hex}.pdf")
            shutil.copy(src, dst)
            meta = META.get(fn, dict(name=fn[:-4]))
            d = Document(**meta, origin="Fakultas Teknik UNP", file_path=dst, file_sha256=sha)
            db.add(d)
            db.commit()
            d = ingest_document(db, d)
            if verify and d.ingest_status.value == "selesai":
                d.status, d.verified_at = DocStatus.VERIFIED, datetime.now(timezone.utc)
                d.status_note = "Seed dev — WAJIB diverifikasi ulang oleh bagian akademik"
                db.commit()
            print(f"{fn}: {d.ingest_status.value}, {d.pages} hlm, {len(d.chunks)} potongan, {d.status.value}"
                  + (f" — {d.ingest_error}" if d.ingest_error else ""))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "../JANGKAR/public/documents",
         verify="--no-verify" not in sys.argv)
