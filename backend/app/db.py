from sqlalchemy import create_engine, JSON
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.types import TypeDecorator

from app.config import get_settings

settings = get_settings()

# Database versi lama (nama lama) -> pandu.db: dipindah otomatis sekali, data tetap utuh.
_OLD_DB = "jang" + "kar.db"
if settings.database_url == "sqlite:///./" + _OLD_DB:          # .env lama yang masih menyebut nama lama
    settings.database_url = "sqlite:///./pandu.db"
if settings.database_url == "sqlite:///./pandu.db":
    import os
    _old = _OLD_DB
    if not os.path.exists("pandu.db") and os.path.exists(_old):
        os.rename(_old, "pandu.db")

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class EmbeddingType(TypeDecorator):
    """pgvector di PostgreSQL, JSON di SQLite (untuk test lokal)."""
    impl = JSON
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            from pgvector.sqlalchemy import Vector
            return dialect.type_descriptor(Vector(settings.embedding_dim))
        return dialect.type_descriptor(JSON())

    def process_result_value(self, value, dialect):
        return None if value is None else [float(x) for x in value]


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
