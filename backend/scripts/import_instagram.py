"""Impor unggahan Instagram baru ke Info Kampus sebagai DRAF (dibaca AI, admin tinggal memeriksa & menerbitkan).

Struktur folder (sama dengan hasil unduhan sebelumnya):
    <folder>/<akun>/<tanggal, mis. "11 Sep">/<nomor>/Capt.txt + 1.jpg, 2.jpg, ...

Pakai (di folder Pandu-Backend):
    .venv\\Scripts\\python.exe -m scripts.import_instagram "C:\\Users\\...\\unduhan-ig" [--tahun 2026] [--terbit]

Tanpa --terbit hasilnya draf: buka Admin -> Info Kampus untuk memeriksa lalu klik Terbitkan.
Poster yang sama tidak diimpor dua kali. Butuh kunci AI (Gemini) di .env agar isi poster terbaca otomatis.
"""
import hashlib
import os
import re
import shutil
import sys
import uuid
from datetime import time

from sqlalchemy import select

from app.api.events import read_poster
from app.config import get_settings
from app.db import SessionLocal
from app.main import init_db
from app.models import Event, EventStatus
from app.services import events as svc

BULAN = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "mei": 5, "may": 5, "jun": 6, "jul": 7, "agu": 8, "agt": 8,
         "aug": 8, "sep": 9, "okt": 10, "oct": 10, "nov": 11, "des": 12, "dec": 12}
IMG = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def _posted(name: str, year: int):
    m = re.match(r"\s*(\d{1,2})\s+([A-Za-z]{3})", name)
    if not m or m.group(2).lower() not in BULAN:
        return None
    from datetime import date
    try:
        return date(year, BULAN[m.group(2).lower()], int(m.group(1)))
    except ValueError:
        return None


def _num(f: str) -> int:
    m = re.match(r"(\d+)", f)
    return int(m.group(1)) if m else 999


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        sys.exit(1)
    root = args[0]
    year = int(args[args.index("--tahun") + 1]) if "--tahun" in args else __import__("datetime").date.today().year
    publish = "--terbit" in args
    init_db()
    s = get_settings()
    folder_posters = os.path.join(s.storage_dir, "posters")
    os.makedirs(folder_posters, exist_ok=True)
    added = skipped = 0
    with SessionLocal() as db:
        for dirpath, _, files in os.walk(root):
            imgs = sorted((f for f in files if os.path.splitext(f)[1].lower() in IMG), key=_num)
            if not imgs:
                continue
            parts = os.path.normpath(os.path.relpath(dirpath, root)).split(os.sep)
            account = next((p for p in parts if not _posted(p, year) and not p.isdigit()), parts[0])
            posted = next((d for d in (_posted(p, year) for p in parts) if d), None)
            caption = ""
            if "Capt.txt" in files:
                with open(os.path.join(dirpath, "Capt.txt"), encoding="utf-8", errors="ignore") as f:
                    caption = f.read().strip()
                if caption.startswith("(postingan ini tidak memiliki caption)"):
                    caption = ""
            src = os.path.join(dirpath, imgs[0])
            with open(src, "rb") as f:
                data = f.read()
            sha = hashlib.sha256(data).hexdigest()
            if db.scalar(select(Event.id).where(Event.poster_sha256 == sha)):
                skipped += 1
                continue
            ext = os.path.splitext(src)[1].lower()
            path = os.path.join(folder_posters, uuid.uuid4().hex + ext)
            shutil.copyfile(src, path)
            ev = Event(title="", poster_path=path, poster_sha256=sha, poster_type=IMG[ext],
                       source_url=f"https://www.instagram.com/{account.strip('@')}/",
                       status=EventStatus.DRAFT)
            db.add(ev)
            db.commit()
            read_poster(ev, caption or None)          # AI membaca poster + caption
            if publish and ev.title:
                ev.status = EventStatus.PUBLISHED
                ev.published_at = svc.compose(posted, time(12, 0)) if posted else None
            db.commit()
            added += 1
            print(f"[{added}] {account} {posted or '-'}: {ev.title or '(judul belum terbaca)'} -> {ev.ai_status}")
    print(f"Selesai: {added} info baru, {skipped} sudah ada.")


if __name__ == "__main__":
    main()
