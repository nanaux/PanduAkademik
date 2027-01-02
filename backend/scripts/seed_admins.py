"""Script seeder untuk membuat/menyinkronkan 3 akun admin resmi sistem Pandu.

Akun yang didaftarkan:
1. Ilham Sanusi (ilham.sanusi@unp.ac.id) - super_admin
2. Diah Pita Loka (diah.pitaloka@unp.ac.id) - admin_akademik
3. Hanna Fadilah (hanna.fadilah@unp.ac.id) - admin_kemahasiswaan
"""
import os
import sys

# Pastikan root backend ada dalam sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import select
from sqlalchemy.orm import Session
from app.db import SessionLocal
from app.models import User
from app.security import hash_password

# Wajib diisi lewat environment; jangan tulis kata sandi di kode karena repo ini publik.
DEFAULT_PASSWORD = os.getenv("DEFAULT_ADMIN_PASSWORD", "")

ADMIN_SEEDS = [
    {
        "email": "ilham.sanusi@unp.ac.id",
        "name": "Ilham Sanusi",
        "role": "super_admin",
        "description": "Otoritas penuh sistem, kelola akun admin, dan konfigurasi RAG.",
    },
    {
        "email": "diah.pitaloka@unp.ac.id",
        "name": "Diah Pita Loka",
        "role": "admin_akademik",
        "description": "Kelola registri dokumen regulasi, penomoran berkas, dan validasi RAG.",
    },
    {
        "email": "hanna.fadilah@unp.ac.id",
        "name": "Hanna Fadilah",
        "role": "admin_kemahasiswaan",
        "description": "Kelola Info Kampus (beasiswa, seminar, lomba), tiket bantuan, dan FAQ.",
    },
]


def seed_admins(db: Session, password: str = DEFAULT_PASSWORD) -> list[dict]:
    results = []
    pwd_hash = hash_password(password)

    for item in ADMIN_SEEDS:
        email = item["email"].lower()
        user = db.scalar(select(User).where(User.email == email))
        if user:
            # Perbarui role, nama, dan pastikan password serta is_active sinkron
            user.role = item["role"]
            user.name = item["name"]
            user.password_hash = pwd_hash
            user.is_active = True
            action = "UPDATED"
        else:
            user = User(
                email=email,
                name=item["name"],
                password_hash=pwd_hash,
                role=item["role"],
                is_active=True,
            )
            db.add(user)
            action = "CREATED"

        db.commit()
        db.refresh(user)
        results.append({
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "role": user.role,
            "action": action,
            "description": item["description"],
        })
    return results


def main():
    print("=== SEEDING 3 AKUN ADMIN RESMI PANDU ===")
    if not DEFAULT_PASSWORD:
        sys.exit("Isi dulu environment DEFAULT_ADMIN_PASSWORD, lalu jalankan lagi.")
    with SessionLocal() as db:
        res = seed_admins(db)
        for r in res:
            print(f"[{r['action']}] ID: {r['id']:<2} | Role: {r['role']:<20} | Email: {r['email']:<26} | Nama: {r['name']}")
    print("\nSeeding admin selesai.")


if __name__ == "__main__":
    from app.main import init_db
    init_db()  # Pastikan tabel & kolom terbaru sudah ada di DB
    main()
