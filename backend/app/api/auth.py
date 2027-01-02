import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Conversation, User, UserDocument
from app.ratelimit import login_limit, password_limit
from app.schemas import AdminCreateIn, AdminPasswordIn, AdminUpdateIn, AdminUserOut, LoginIn, TokenOut
from app.config import get_settings
from app.security import (ADMIN_ROLES, create_token, hash_password, require_admin,
                          require_super_admin, require_user, verify_password)
from app.services.audit import log_admin_activity

router = APIRouter(prefix="/api/auth", tags=["auth"])
admin_router = APIRouter(prefix="/api/admin/users", tags=["kelola admin"])


@router.post("/login", response_model=TokenOut, dependencies=[Depends(login_limit)])
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Email atau kata sandi salah")
    if not user.is_active:
        raise HTTPException(403, "Akun dinonaktifkan. Hubungi admin akademik.")
    from app.models import now as _now
    user.last_login_at = _now()
    db.commit()
    if user.role in ADMIN_ROLES:
        log_admin_activity(
            db, user,
            action="LOGIN",
            entity_type="user",
            entity_id=user.id,
            details=f"Login admin berhasil: {user.name} ({user.email})",
        )
    return TokenOut(access_token=create_token(user),
                    user={"id": user.id, "email": user.email, "name": user.name, "role": user.role})


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    email: str = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)


@router.post("/register", response_model=TokenOut, status_code=201, dependencies=[Depends(login_limit)])
def register(body: RegisterIn, db: Session = Depends(get_db)):
    """Pendaftaran akun mahasiswa (role "mahasiswa").

    Untuk sementara email apa pun diterima. Setelah SSO/izin kampus tersedia,
    isi ALLOWED_EMAIL_DOMAINS (mis. "student.unp.ac.id") untuk membatasi ke
    email UNP. Akun hanya dipakai untuk masuk - pertanyaan tetap dicatat
    tanpa dikaitkan ke akun.
    """
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "Format email tidak valid")
    domains = get_settings().email_domains
    if domains and not any(email.endswith("@" + d) or email.endswith("." + d) for d in domains):
        raise HTTPException(403, "Pendaftaran hanya untuk email " + " / ".join("@" + d for d in domains))
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "Email sudah terdaftar. Silakan masuk.")
    user = User(email=email, name=body.name.strip(), password_hash=hash_password(body.password), role="mahasiswa")
    db.add(user)
    db.commit()
    return TokenOut(access_token=create_token(user),
                    user={"id": user.id, "email": user.email, "name": user.name, "role": user.role})


@router.get("/me")
def me(user: User = Depends(require_user)):
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role}


class ProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=255)


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


def _public(user: User) -> dict:
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role}


@router.patch("/me")
def update_me(body: ProfileIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Ubah nama tampilan (admin & mahasiswa). Email adalah identitas login dan tidak diubah di sini."""
    user.name = body.name.strip()
    db.commit()
    return _public(user)


@router.post("/password", status_code=204, dependencies=[Depends(password_limit)])
def change_password(body: PasswordIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Ganti kata sandi. Kata sandi lama wajib benar; dibatasi laju seperti login."""
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Kata sandi saat ini salah")
    if body.new_password == body.current_password:
        raise HTTPException(422, "Kata sandi baru harus berbeda dari yang lama")
    user.password_hash = hash_password(body.new_password)
    db.commit()



class DeleteAccountIn(BaseModel):
    password: str


@router.delete("/me", status_code=204, dependencies=[Depends(password_limit)])
def delete_me(body: DeleteAccountIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Hapus akun sendiri beserta riwayat chat & PDF pribadinya.

    Diwajibkan Google Play & App Store untuk aplikasi yang punya akun. Kata sandi
    diminta ulang supaya ponsel yang tertinggal terbuka tidak bisa menghapus akun.
    Data dihapus eksplisit (bukan mengandalkan ON DELETE CASCADE, yang di SQLite
    tidak aktif secara bawaan). Catatan evaluasi tidak tersentuh karena memang
    tidak pernah memuat identitas.
    """
    import os
    if user.role in ADMIN_ROLES:
        raise HTTPException(403, "Akun admin tidak bisa dihapus dari sini.")
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(400, "Kata sandi salah")
    for c in db.scalars(select(Conversation).where(Conversation.owner_id == user.id)).all():
        db.delete(c)
    for d in db.scalars(select(UserDocument).where(UserDocument.owner_id == user.id)).all():
        if d.file_path and os.path.exists(d.file_path):
            os.remove(d.file_path)
        db.delete(d)
    db.delete(user)
    db.commit()


# ---------- Manajemen Multi-Admin (/api/admin/users) ----------

@admin_router.get("", response_model=list[AdminUserOut])
def list_admins(db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    """Daftar semua admin beserta rolenya."""
    return db.scalars(select(User).where(User.role.in_(ADMIN_ROLES)).order_by(User.id)).all()


@admin_router.post("", response_model=AdminUserOut, status_code=201)
def create_admin(body: AdminCreateIn, db: Session = Depends(get_db), current_user: User = Depends(require_super_admin)):
    """Tambah akun admin baru (hanya bisa diakses super_admin)."""
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "Format email tidak valid")
    if body.role not in ADMIN_ROLES:
        raise HTTPException(422, f"Role admin tidak valid. Pilihan: {', '.join(sorted(ADMIN_ROLES))}")
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "Email sudah terdaftar")
    new_admin = User(
        email=email,
        name=body.name.strip(),
        password_hash=hash_password(body.password),
        role=body.role,
        is_active=True,
    )
    db.add(new_admin)
    db.commit()
    db.refresh(new_admin)
    log_admin_activity(
        db, current_user,
        action="TAMBAH_ADMIN",
        entity_type="user",
        entity_id=new_admin.id,
        details=f"Menambahkan akun admin baru: {new_admin.name} ({new_admin.email}) dengan role {new_admin.role}",
    )
    return new_admin


SUPER_ROLES = ("super_admin", "admin")


def _admin_or_404(db: Session, admin_id: int) -> User:
    target = db.get(User, admin_id)
    if not target or target.role not in ADMIN_ROLES:
        raise HTTPException(404, "Akun admin tidak ditemukan")
    return target


def _other_active_supers(db: Session, exclude_id: int) -> int:
    return len(db.scalars(select(User.id).where(
        User.role.in_(SUPER_ROLES), User.is_active.is_(True), User.id != exclude_id)).all())


@admin_router.patch("/{admin_id}", response_model=AdminUserOut)
def update_admin(admin_id: int, body: AdminUpdateIn, db: Session = Depends(get_db),
                 current_user: User = Depends(require_super_admin)):
    """Ubah nama, email, peran, atau status aktif akun admin (hanya Super Admin)."""
    target = _admin_or_404(db, admin_id)
    changes = []
    if body.email is not None:
        email = body.email.strip().lower()
        if not EMAIL_RE.match(email):
            raise HTTPException(422, "Format email tidak valid")
        if email != target.email:
            if db.scalar(select(User).where(User.email == email, User.id != target.id)):
                raise HTTPException(409, "Email sudah terdaftar")
            changes.append(f"email {target.email} -> {email}")
            target.email = email
    if body.name is not None and body.name.strip() != target.name:
        changes.append(f"nama {target.name} -> {body.name.strip()}")
        target.name = body.name.strip()
    if body.role is not None and body.role != target.role:
        if body.role not in ADMIN_ROLES:
            raise HTTPException(422, f"Role admin tidak valid. Pilihan: {', '.join(sorted(ADMIN_ROLES))}")
        if target.role in SUPER_ROLES and body.role not in SUPER_ROLES and not _other_active_supers(db, target.id):
            raise HTTPException(400, "Tidak dapat menurunkan peran satu-satunya Super Admin aktif.")
        changes.append(f"role {target.role} -> {body.role}")
        target.role = body.role
    if body.is_active is not None and body.is_active != target.is_active:
        if not body.is_active:
            if target.id == current_user.id:
                raise HTTPException(400, "Anda tidak dapat menonaktifkan akun Anda sendiri.")
            if target.role in SUPER_ROLES and not _other_active_supers(db, target.id):
                raise HTTPException(400, "Tidak dapat menonaktifkan satu-satunya Super Admin aktif.")
        changes.append("status " + ("aktif" if body.is_active else "nonaktif"))
        target.is_active = body.is_active
    db.commit()
    db.refresh(target)
    if changes:
        log_admin_activity(db, current_user, action="UBAH_ADMIN", entity_type="user", entity_id=target.id,
                           details=f"Mengubah akun admin {target.name}: " + "; ".join(changes))
    return target


@admin_router.post("/{admin_id}/reset-password", status_code=204)
def reset_admin_password(admin_id: int, body: AdminPasswordIn, db: Session = Depends(get_db),
                         current_user: User = Depends(require_super_admin)):
    """Atur ulang kata sandi akun admin (hanya Super Admin)."""
    target = _admin_or_404(db, admin_id)
    target.password_hash = hash_password(body.password)
    db.commit()
    log_admin_activity(db, current_user, action="RESET_SANDI_ADMIN", entity_type="user", entity_id=target.id,
                       details=f"Mereset kata sandi akun admin {target.name} ({target.email})")


@admin_router.delete("/{admin_id}", status_code=204)
def delete_admin(admin_id: int, db: Session = Depends(get_db),
                 current_user: User = Depends(require_super_admin)):
    """Hapus akun admin (hanya Super Admin). Riwayat aktivitasnya tetap tersimpan."""
    target = _admin_or_404(db, admin_id)
    if target.id == current_user.id:
        raise HTTPException(400, "Anda tidak dapat menghapus akun Anda sendiri.")
    if target.role in SUPER_ROLES and not _other_active_supers(db, target.id):
        raise HTTPException(400, "Tidak dapat menghapus satu-satunya Super Admin aktif.")
    name, email = target.name, target.email
    # Lepaskan tautan log ke akun ini (nama & email pelaku sudah tersalin di tiap baris log).
    from sqlalchemy import update
    from app.models import AdminActivityLog
    db.execute(update(AdminActivityLog).where(AdminActivityLog.user_id == target.id)
               .values(user_id=None, actor_name=name, actor_email=email))
    db.delete(target)
    db.commit()
    log_admin_activity(db, current_user, action="HAPUS_ADMIN", entity_type="user", entity_id=admin_id,
                       details=f"Menghapus akun admin {name} ({email})")
