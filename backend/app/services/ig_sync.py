"""Info Kampus otomatis dari Instagram - dua jalur, keduanya menghasilkan DRAF yang dibaca AI:

1) Instagram Graph API (resmi Meta, "Business Discovery")
   Butuh: akun Instagram Bisnis/Kreator milik kampus/admin yang terhubung ke Halaman Facebook + Meta App.
   .env:  IG_ACCESS_TOKEN=<token jangka panjang>   IG_USER_ID=<id akun IG bisnis milik Anda>
          IG_WATCH_USERNAMES=kemahasiswaan_unp,genbi_unp,bemftkmunp_   (akun publik bisnis/kreator yang dipantau)
   Pandu memeriksa tiap IG_SYNC_HOURS jam (bawaan 6) dan mengambil unggahan baru.

2) Folder kotak masuk (tanpa izin Meta)
   Salin hasil unduhan IG (format sama: <akun>/<tanggal>/<nomor>/Capt.txt + gambar) ke  storage/ig_inbox/
   Pandu memprosesnya tiap 15 menit, lalu memindahkannya ke storage/ig_inbox/_selesai/.

Admin tinggal memeriksa draf di Admin -> Info Kampus lalu klik Terbitkan.
"""
import hashlib
import logging
import os
import re
import shutil
import uuid
from datetime import date, datetime, time, timezone
from pathlib import Path

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Event, EventStatus
from app.services import events as svc

log = logging.getLogger("pandu.ig")
GRAPH = "https://graph.facebook.com/v21.0"
IMG = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
BULAN = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "mei": 5, "may": 5, "jun": 6, "jul": 7, "agu": 8, "agt": 8,
         "aug": 8, "sep": 9, "okt": 10, "oct": 10, "nov": 11, "des": 12, "dec": 12}


def _store_image(db: Session, data: bytes, ext: str) -> tuple[str, str, str] | None:
    """Simpan gambar poster; None bila poster yang sama sudah ada."""
    sha = hashlib.sha256(data).hexdigest()
    if db.scalar(select(Event.id).where(Event.poster_sha256 == sha)):
        return None
    folder = Path(get_settings().storage_dir) / "posters"
    folder.mkdir(parents=True, exist_ok=True)
    path = str(folder / (uuid.uuid4().hex + ext))
    with open(path, "wb") as f:
        f.write(data)
    return path, sha, IMG.get(ext, "image/jpeg")


def _new_draft(db: Session, stored, caption: str, source_url: str | None, posted: date | None) -> Event:
    from app.api.events import read_poster
    path, sha, mime = stored
    ev = Event(title="", poster_path=path, poster_sha256=sha, poster_type=mime,
               source_url=svc._clean_url(source_url), status=EventStatus.DRAFT)
    db.add(ev)
    db.commit()
    read_poster(ev, caption or None)        # AI membaca poster + caption (tanpa kunci AI: admin isi manual)
    if posted:
        ev.extracted = {**(ev.extracted or {}), "posted": posted.isoformat()}
    db.commit()
    return ev


# ---------- Jalur 1: Instagram Graph API ----------

def sync_graph(db: Session, limit: int = 10) -> dict:
    s = get_settings()
    if not (s.ig_access_token and s.ig_user_id and s.ig_watch_usernames):
        return {"enabled": False, "added": 0}
    added, errors = 0, []
    fields = ("business_discovery.username({u}){{media.limit(%d){{id,caption,media_type,media_url,"
              "permalink,timestamp,children{{media_type,media_url}}}}}}" % limit)
    for username in [u.strip().lstrip("@") for u in s.ig_watch_usernames.split(",") if u.strip()]:
        try:
            r = httpx.get(f"{GRAPH}/{s.ig_user_id}", timeout=30,
                          params={"fields": fields.format(u=username), "access_token": s.ig_access_token})
            r.raise_for_status()
            media = r.json().get("business_discovery", {}).get("media", {}).get("data", [])
        except Exception as e:  # noqa: BLE001
            errors.append(f"{username}: {e}")
            continue
        for m in media:
            link = m.get("permalink")
            if link and db.scalar(select(Event.id).where(Event.source_url == link)):
                continue
            url = m.get("media_url")
            if m.get("media_type") == "CAROUSEL_ALBUM":
                kids = [c for c in (m.get("children") or {}).get("data", []) if c.get("media_type") == "IMAGE"]
                url = kids[0]["media_url"] if kids else None
            elif m.get("media_type") != "IMAGE":
                continue                       # video/reels: lewati (tidak ada poster)
            if not url:
                continue
            try:
                img = httpx.get(url, timeout=60)
                img.raise_for_status()
            except Exception as e:  # noqa: BLE001
                errors.append(f"{username} {link}: {e}")
                continue
            stored = _store_image(db, img.content, ".jpg")
            if not stored:
                continue
            posted = None
            if m.get("timestamp"):
                try:
                    posted = datetime.fromisoformat(m["timestamp"].replace("+0000", "+00:00")).date()
                except ValueError:
                    pass
            _new_draft(db, stored, m.get("caption") or "", link, posted)
            added += 1
    if added or errors:
        log.info("Sinkron Instagram: %d draf baru%s", added, f", {len(errors)} galat" if errors else "")
    return {"enabled": True, "added": added, "errors": errors[:10]}


# ---------- Jalur 2: folder kotak masuk ----------

def _posted_from(name: str, year: int) -> date | None:
    m = re.match(r"\s*(\d{1,2})[\s_-]+([A-Za-z]{3})", name)
    if not m or m.group(2).lower() not in BULAN:
        return None
    try:
        return date(year, BULAN[m.group(2).lower()], int(m.group(1)))
    except ValueError:
        return None


def _num(f: str) -> int:
    m = re.search(r"(\d+)", f)
    return int(m.group(1)) if m else 999


def import_folder(db: Session, root: str | Path, year: int | None = None, account_hint: str | None = None) -> dict:
    """Impor semua posting (folder berisi gambar + Capt.txt opsional) di bawah root sebagai draf."""
    root = Path(root)
    year = year or date.today().year
    added = skipped = 0
    for dirpath, dirnames, files in os.walk(root):
        dirnames[:] = [d for d in dirnames if not d.startswith("_")]
        imgs = sorted((f for f in files if os.path.splitext(f)[1].lower() in IMG), key=_num)
        if not imgs:
            continue
        parts = Path(os.path.relpath(dirpath, root)).parts
        account = account_hint or next((p for p in parts if not _posted_from(p, year) and not p.isdigit()), None)
        posted = next((d for d in (_posted_from(p, year) for p in parts) if d), None)
        caption = ""
        cap = Path(dirpath) / "Capt.txt"
        if cap.exists():
            caption = cap.read_text(encoding="utf-8", errors="ignore").strip()
            if caption.startswith("(postingan ini tidak memiliki caption)") or "[CATATAN:" in caption:
                caption = ""
        src = Path(dirpath) / imgs[0]
        stored = _store_image(db, src.read_bytes(), src.suffix.lower())
        if not stored:
            skipped += 1
            continue
        link = f"https://www.instagram.com/{account.strip('@')}/" if account else None
        _new_draft(db, stored, caption, link, posted)
        added += 1
    return {"added": added, "skipped": skipped}


def sync_inbox(db: Session) -> dict:
    inbox = Path(get_settings().storage_dir) / "ig_inbox"
    inbox.mkdir(parents=True, exist_ok=True)
    done = inbox / "_selesai"
    total = {"added": 0, "skipped": 0}
    for item in sorted(inbox.iterdir()):
        if item.name.startswith("_") or not item.is_dir():
            continue
        res = import_folder(db, item)
        total["added"] += res["added"]
        total["skipped"] += res["skipped"]
        done.mkdir(exist_ok=True)
        target = done / f"{item.name}-{datetime.now(timezone.utc):%Y%m%d%H%M%S}"
        shutil.move(str(item), str(target))
    if total["added"]:
        log.info("Kotak masuk Instagram: %d draf baru", total["added"])
    return total


def run_all(db: Session) -> dict:
    out = {"inbox": sync_inbox(db)}
    out["graph"] = sync_graph(db)
    return out
