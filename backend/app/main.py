from contextlib import asynccontextmanager

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from app.api import auth, chat, dashboard, documents, evaluation
from app.config import get_settings
from app.db import Base, SessionLocal, engine
from app.models import User
from app.security import hash_password
from app.services.registry import expire_outdated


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


def init_db():
    if get_settings().is_postgres:
        run_migrations()
    else:
        Base.metadata.create_all(engine)
    s = get_settings()
    with SessionLocal() as db:
        if not db.scalar(select(User).where(User.email == s.admin_email.lower())):
            db.add(User(email=s.admin_email.lower(), name="Admin Akademik",
                        password_hash=hash_password(s.admin_password), role="admin"))
            db.commit()
        expire_outdated(db)


def _expire_job():
    with SessionLocal() as db:
        expire_outdated(db)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    sched = BackgroundScheduler(timezone="Asia/Jakarta")
    sched.add_job(_expire_job, "cron", hour=0, minute=5)
    sched.start()
    yield
    sched.shutdown()


app = FastAPI(title="JANGKAR API", version="0.1.0",
              description="Asisten Layanan Akademik Berbasis Dokumen Resmi Kampus — backend",
              lifespan=lifespan)
app.add_middleware(CORSMiddleware,
                   allow_origins=[o.strip() for o in get_settings().cors_origins.split(",")],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
for r in (auth, documents, chat, dashboard, evaluation):
    app.include_router(r.router)


@app.get("/api/health", tags=["sistem"])
def health():
    with SessionLocal() as db:
        db.execute(text("SELECT 1"))
    return {"status": "ok"}
