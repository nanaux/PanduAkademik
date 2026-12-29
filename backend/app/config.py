from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./jangkar.db"
    storage_dir: str = "./storage"

    jwt_secret: str = "dev-secret-change-me-minimal-32-karakter!!"
    jwt_expire_minutes: int = 480
    admin_email: str = "admin@jangkar.local"
    admin_password: str = "admin123"

    cors_origins: str = "http://localhost:5173"

    embedding_provider: str = "fake"
    llm_provider: str = "fake"
    openai_base_url: str = "https://api.openai.com/v1"
    openai_api_key: str = ""
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536
    llm_model: str = "gpt-4o-mini"

    top_k: int = 5
    similarity_threshold: float = 0.35
    grounding_threshold: float = 0.5
    chunk_size: int = 800
    chunk_overlap: int = 150

    # Pembatasan laju & anggaran (0 = nonaktif)
    chat_rate_per_minute: int = 20
    login_rate_per_15min: int = 10
    daily_question_limit: int = 0
    llm_timeout_seconds: float = 20.0

    refusal_message: str = (
        "Maaf, JANGKAR tidak menemukan jawaban atas pertanyaan ini di dokumen resmi "
        "yang terverifikasi. Silakan hubungi Bagian Akademik Fakultas Teknik UNP."
    )

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")


@lru_cache
def get_settings() -> Settings:
    return Settings()
