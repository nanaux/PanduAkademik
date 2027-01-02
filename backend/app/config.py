from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./pandu.db"
    storage_dir: str = "./storage"
    # Folder hasil build frontend (npm run build -> dist). Kosong = cari otomatis folder saudara yang berisi
    # package.json + dist/index.html (mis. ../Pandu-Frontend/dist atau "../Pandu Fronend/dist").
    frontend_dist: str = ""
    # Android App Links: sidik SHA-256 sertifikat APK rilis (dari workflow: sha256-fingerprint.txt), pisahkan koma
    android_sha256: str = ""
    android_package: str = "id.ac.unp.pandu"
    # Hubungi admin: kontak langsung yang tampil di halaman Bantuan (kosong = tidak ditampilkan)
    support_email: str = ""
    support_whatsapp: str = ""   # isi lewat SUPPORT_WHATSAPP di .env (0812... juga boleh; diubah ke 62 otomatis)
    support_office: str = ""            # mis. "Gedung Rektorat Lt. 1, Senin-Jumat 08.00-16.00"

    jwt_secret: str = "dev-secret-change-me-minimal-32-karakter!!"
    jwt_expire_minutes: int = 480
    admin_email: str = "admin@pandu.local"
    admin_password: str = "admin123"

    # Web (Vite) + aplikasi HP hasil bungkus Capacitor (Android: http(s)://localhost, iOS: capacitor://localhost)
    cors_origins: str = "http://localhost:5173,http://localhost,https://localhost,capacitor://localhost"

    embedding_provider: str = "fake"
    llm_provider: str = "fake"
    openai_base_url: str = "https://api.openai.com/v1"
    openai_api_key: str = ""
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536
    llm_model: str = "gpt-4o-mini"
    # Model untuk membaca poster (harus bisa menerima gambar). Kosong = pakai LLM_MODEL.
    vision_model: str = ""

    top_k: int = 5
    similarity_threshold: float = 0.35
    grounding_threshold: float = 0.5
    chunk_size: int = 800
    chunk_overlap: int = 150

    # Akses mahasiswa. Saat ini cukup email + kata sandi (SSO UNP belum tersedia).
    # ALLOWED_EMAIL_DOMAINS kosong = semua email boleh mendaftar; isi mis.
    # "student.unp.ac.id,unp.ac.id" untuk membatasi ke email kampus saja.
    require_student_login: bool = True
    allowed_email_domains: str = ""

    @property
    def email_domains(self) -> list[str]:
        return [d.strip().lower().lstrip("@") for d in self.allowed_email_domains.split(",") if d.strip()]

    # Dokumen pribadi mahasiswa (PDF yang diunggah untuk ditanyakan sendiri)
    user_document_ttl_hours: int = 72     # dihapus otomatis setelah ini
    max_user_documents: int = 5           # dokumen aktif per mahasiswa

    # Batas unggah (MB). GET /api/config/public membagikannya ke frontend, jadi
    # angka di layar admin selalu sama dengan yang ditegakkan di sini.
    max_upload_mb: int = 100      # satu dokumen PDF
    max_zip_mb: int = 200         # arsip ZIP untuk unggah banyak dokumen
    max_zip_entries: int = 50     # jumlah PDF maksimal di dalam satu ZIP
    max_scan_mb: int = 25         # berkas pindaian untuk OCR
    max_avatar_mb: int = 5
    max_poster_mb: int = 10       # foto/poster Info Kampus (JPG, PNG, WebP)

    # Pembatasan laju & anggaran (0 = nonaktif)
    chat_rate_per_minute: int = 20
    login_rate_per_15min: int = 10
    daily_question_limit: int = 0
    llm_timeout_seconds: float = 20.0
    # Gemini: kosong = otomatis matikan 'thinking' agar cepat; 'off' = jangan kirim; atau none/minimal/low
    llm_reasoning_effort: str = ""
    # fast = cek grounding + jawaban dalam SATU panggilan model (cepat); strict = dua panggilan terpisah
    rag_mode: str = "fast"
    answer_cache_minutes: int = 30
    seed_info_kampus: bool = True
    # Instagram otomatis (lihat app/services/ig_sync.py). Kosong = hanya folder storage/ig_inbox yang dipantau.
    ig_access_token: str = ""
    ig_user_id: str = ""
    ig_watch_usernames: str = ""
    ig_sync_hours: int = 6    # impor otomatis seed/info_kampus (unggahan Instagram) saat server menyala   # pertanyaan sama (mis. tombol FAQ) dijawab dari cache; 0 = mati

    refusal_message: str = (
        "Maaf, Pandu tidak menemukan jawaban atas pertanyaan ini di dokumen resmi "
        "yang terverifikasi. Silakan hubungi Bagian Akademik Fakultas Teknik UNP."
    )

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")


@lru_cache
def get_settings() -> Settings:
    return Settings()
