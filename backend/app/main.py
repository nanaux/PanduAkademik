import logging
from contextlib import asynccontextmanager

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from app.api import (admin_logs, auth, chat, conversations, dashboard, documents,
                     evaluation, events, faq, me_events, my_documents, support)
from app.config import get_settings
from app.db import Base, SessionLocal, engine
from app.models import Faq, User
from app.security import hash_password
from app.services.registry import expire_outdated

# Tampilkan log Pandu (mis. lama tiap tahap jawaban) di jendela server.
_h = logging.StreamHandler()
_h.setFormatter(logging.Formatter("PANDU %(levelname)s: %(message)s"))
logging.getLogger("pandu").addHandler(_h)
logging.getLogger("pandu").setLevel(logging.INFO)


def run_migrations():
    """PostgreSQL: skema dikelola Alembic (migrations/). SQLite (dev/test): create_all."""
    import os
    from alembic import command
    from alembic.config import Config
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    cfg = Config(os.path.join(root, "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(root, "migrations"))
    cfg.attributes["configure_logger"] = False
    with engine.begin() as conn:
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")


def _sqlite_add_missing_columns():
    """create_all() membuat tabel baru tetapi tidak menambah kolom ke tabel lama.

    Database SQLite dev yang dibuat sebelum sebuah kolom ditambahkan ke model
    (mis. documents.skip_pages) akan gagal di setiap query ("no such column").
    Kolom nullable yang hilang ditambahkan di sini; skema PostgreSQL tetap
    dikelola Alembic.
    """
    from sqlalchemy import inspect
    insp = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            have = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                default = getattr(col.server_default, "arg", None)
                if col.name in have or (not col.nullable and default is None):
                    continue
                ddl = col.type.compile(dialect=engine.dialect)
                extra = f" NOT NULL DEFAULT '{default}'" if default is not None else ""   # mis. documents.topic
                conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {ddl}{extra}'))


def _sqlite_relax_log_user_id():
    """DB SQLite lama punya admin_activity_logs.user_id NOT NULL; log kini harus tetap ada walau
    akun adminnya dihapus, jadi tabelnya dibangun ulang sekali (data dipindahkan utuh)."""
    from sqlalchemy import inspect
    insp = inspect(engine)
    if not insp.has_table("admin_activity_logs"):
        return
    col = next((c for c in insp.get_columns("admin_activity_logs") if c["name"] == "user_id"), None)
    if not col or col["nullable"]:
        return
    cols = [c["name"] for c in insp.get_columns("admin_activity_logs")]
    names = ", ".join(f'"{c}"' for c in cols)
    with engine.begin() as conn:
        for ix in insp.get_indexes("admin_activity_logs"):
            conn.execute(text(f'DROP INDEX IF EXISTS "{ix["name"]}"'))
        conn.execute(text('ALTER TABLE admin_activity_logs RENAME TO _admin_activity_logs_old'))
        Base.metadata.tables["admin_activity_logs"].create(conn)
        conn.execute(text(f'INSERT INTO admin_activity_logs ({names}) SELECT {names} FROM _admin_activity_logs_old'))
        conn.execute(text('DROP TABLE _admin_activity_logs_old'))


def init_db():
    if get_settings().is_postgres:
        run_migrations()
    else:
        Base.metadata.create_all(engine)
        _sqlite_add_missing_columns()
        _sqlite_relax_log_user_id()
    s = get_settings()
    with SessionLocal() as db:
        # Data dari versi lama: email admin & kode alasan tolak lama -> nama Pandu.
        old_dom = "@jang" + "kar.local"
        for u in db.scalars(select(User).where(User.email.like(f"%{old_dom}"))).all():
            new = u.email.replace(old_dom, "@pandu.local")
            if not db.scalar(select(User.id).where(User.email == new)):
                u.email = new
        db.execute(text("UPDATE query_logs SET refusal_reason = 'gerbang_grounding' "
                        "WHERE refusal_reason = :old"), {"old": "gerbang_pen" + "jang" + "karan"})
        db.execute(text("UPDATE query_logs SET answer = REPLACE(answer, :old, 'Pandu')"), {"old": "JANG" + "KAR"})
        db.execute(text("UPDATE documents SET status = 'Tidak Berlaku' WHERE status = 'Dicabut'"))
        db.commit()
        admin_email = s.admin_email.lower().replace(old_dom, "@pandu.local")
        if not db.scalar(select(User).where(User.email == admin_email)):
            db.add(User(email=admin_email, name="Admin Akademik",
                        password_hash=hash_password(s.admin_password), role="admin"))
            db.commit()
        if not db.scalar(select(Faq.id).limit(1)):
            db.add_all([Faq(question=q, answer=a, category=c, sort_order=i)
                        for i, (q, a, c) in enumerate(DEFAULT_FAQS)])
            db.commit()
        expire_outdated(db)
        from app.services.seed_info import import_on_startup
        import_on_startup(db)          # Info Kampus awal dari Instagram (sekali per entri)


DEFAULT_FAQS = [
    ("Apa itu Pandu?",
     "Pandu adalah asisten yang membantu mahasiswa menemukan ketentuan akademik langsung dari "
     "dokumen resmi universitas, lengkap dengan dokumen, pasal, dan halaman sumbernya.", "Umum"),
    ("Apakah jawaban Pandu pasti benar?",
     "Pandu hanya menjawab dari dokumen resmi yang sudah diverifikasi admin, dan menolak menjawab "
     "bila tidak ada sumber yang mendukung. Meski begitu, selalu periksa kutipan dan dokumen aslinya "
     "lewat tombol Lihat Sumber, dan tanyakan ke unit akademik untuk keputusan resmi.", "Umum"),
    ("Apakah saya perlu akun?",
     "Ya. Pandu khusus untuk mahasiswa UNP, jadi Anda perlu mendaftar dan masuk dengan email "
     "sebelum bertanya. Pertanyaan Anda tetap dicatat tanpa dikaitkan ke akun.", "Privasi"),
    ("Apakah pertanyaan saya disimpan?",
     "Ada dua catatan terpisah. Riwayat chat disimpan di akun Anda supaya bisa dibuka lagi dari HP atau "
     "laptop lain. Hanya Anda yang bisa melihatnya, dan bisa dihapus kapan saja di Pengaturan. Selain itu, "
     "pertanyaan tentang dokumen resmi dicatat untuk evaluasi mutu sistem tanpa nama, email, maupun alamat IP.", "Privasi"),
    ("Bagaimana melihat sumber sebuah jawaban?",
     "Di bawah setiap jawaban ada kartu sumber berisi nama dokumen, bagian, halaman, dan kutipan. "
     "Tombol Lihat Sumber membuka PDF di halaman yang dikutip.", "Penggunaan"),
]


def _expire_job():
    with SessionLocal() as db:
        expire_outdated(db)


def _ig_inbox_job():
    from app.services.ig_sync import sync_inbox
    with SessionLocal() as db:
        sync_inbox(db)


def _ig_graph_job():
    from app.services.ig_sync import sync_graph
    with SessionLocal() as db:
        sync_graph(db)


def _purge_user_documents_job():
    with SessionLocal() as db:
        my_documents.purge_expired_user_documents(db)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    sched = BackgroundScheduler(timezone="Asia/Jakarta")
    sched.add_job(_expire_job, "cron", hour=0, minute=5)
    sched.add_job(_purge_user_documents_job, "interval", hours=1)
    sched.add_job(_ig_inbox_job, "interval", minutes=15)
    if get_settings().ig_access_token:
        sched.add_job(_ig_graph_job, "interval", hours=max(1, get_settings().ig_sync_hours))
    sched.start()
    yield
    sched.shutdown()


app = FastAPI(title="Pandu API", version="0.1.0",
              description="Pandu | Pemandu Kampus UNP (dokumen resmi + Info Kampus), backend",
              lifespan=lifespan)
from app.i18n import LanguageMiddleware  # noqa: E402

app.add_middleware(LanguageMiddleware)   # Accept-Language: id | en | zh
app.add_middleware(CORSMiddleware,
                   allow_origins=[o.strip() for o in get_settings().cors_origins.split(",")],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
for r in (auth, documents, chat, conversations, dashboard, evaluation, events, faq, me_events, my_documents, support, admin_logs):
    app.include_router(r.router)
app.include_router(auth.admin_router)


@app.exception_handler(Exception)
async def _server_error(request, exc):
    """Error tak terduga: catat lengkap di jendela server, kirim pesan singkat (bukan halaman kosong)."""
    from fastapi.responses import JSONResponse
    logging.getLogger("pandu").exception("Error di %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={
        "detail": f"Terjadi kesalahan di server Pandu ({type(exc).__name__}: {str(exc)[:200]}). "
                  "Lihat jendela server untuk rinciannya."})


@app.get("/api/config/public", tags=["sistem"])
def public_config():
    """Pengaturan yang perlu diketahui frontend, tanpa login.

    Frontend membaca batas unggah dari sini, jadi teks "maks. 100 MB" di layar
    dan batas yang ditegakkan server selalu satu angka yang sama.
    """
    s = get_settings()
    mb = 1024 * 1024
    return {
        "uploads": {
            "document": {"max_bytes": s.max_upload_mb * mb, "extensions": ["pdf", "docx"]},
            "archive": {"max_bytes": s.max_zip_mb * mb, "max_entries": s.max_zip_entries},
            "scan": {"max_bytes": s.max_scan_mb * mb},
            "avatar": {"max_bytes": s.max_avatar_mb * mb},
            "poster": {"max_bytes": s.max_poster_mb * mb},
        },
        "chat": {"max_question_chars": 1000},
        "my_documents": {"max_active": s.max_user_documents, "ttl_hours": s.user_document_ttl_hours},
        "support": {"email": s.support_email or None, "whatsapp": support.wa_number(s.support_whatsapp),
                    "office": s.support_office or None},
        "auth": {
            "student_login_required": s.require_student_login,
            "allowed_email_domains": s.email_domains,
        },
    }


@app.get("/api/health", tags=["sistem"])
def health():
    with SessionLocal() as db:
        db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/.well-known/assetlinks.json", include_in_schema=False)
def assetlinks():
    """Android App Links: tautan https://<alamat-pandu>/info... langsung membuka APK Pandu (bila terpasang)."""
    s = get_settings()
    prints = [x.strip().upper() for x in s.android_sha256.split(",") if x.strip()]
    if not prints:
        return []
    return [{"relation": ["delegate_permission/common.handle_all_urls"],
             "target": {"namespace": "android_app", "package_name": s.android_package,
                        "sha256_cert_fingerprints": prints}}]


# ---------- Frontend jadi satu dengan backend ----------
# Setelah `npm run build` di folder frontend, cukup jalankan backend lalu buka http://localhost:8000.
# Tanpa folder dist, bagian ini dilewati (mode pengembangan biasa: Vite di :5173).
def _frontend_dist():
    from pathlib import Path
    s = get_settings()
    candidates = [Path(s.frontend_dist)] if s.frontend_dist else []
    project = Path(__file__).resolve().parents[2]          # folder yang berisi Pandu-Backend
    try:
        candidates += [p / "dist" for p in sorted(project.iterdir()) if p.is_dir() and (p / "package.json").exists()]
    except OSError:
        pass
    for c in candidates:
        if (c / "index.html").is_file():
            return c.resolve()
    return None


FRONTEND_DIST = _frontend_dist()
if FRONTEND_DIST:
    from fastapi import HTTPException
    from fastapi.responses import FileResponse

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        """Berkas build frontend (JS, CSS, gambar, suara); rute lain -> index.html (React Router)."""
        if path.startswith("api/") or path == "api":
            raise HTTPException(404, "Tidak ditemukan")
        target = (FRONTEND_DIST / path).resolve() if path else FRONTEND_DIST / "index.html"
        if path and target.is_file() and FRONTEND_DIST in target.parents:
            cache = "public, max-age=31536000, immutable" if "/assets/" in f"/{path}" else "no-cache"
            return FileResponse(target, headers={"Cache-Control": cache})
        return FileResponse(FRONTEND_DIST / "index.html", headers={"Cache-Control": "no-cache"})
