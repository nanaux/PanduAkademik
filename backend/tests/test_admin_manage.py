"""Kelola admin (ubah / reset sandi / hapus) dan pembersihan log aktivitas."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db import SessionLocal
from app.models import AdminActivityLog, User
import pytest

from scripts.seed_admins import DEFAULT_PASSWORD, seed_admins


@pytest.fixture(autouse=True)
def _admins_terdaftar(client):
    with SessionLocal() as db:
        seed_admins(db, password=DEFAULT_PASSWORD)


_CACHE = {}


def _login(client, email, password=DEFAULT_PASSWORD):
    """Masuk sekali per akun/sandi (batas laju login dipakai bersama oleh seluruh tes)."""
    key = (email, password)
    if key not in _CACHE:
        r = client.post("/api/auth/login", json={"email": email, "password": password})
        assert r.status_code == 200, r.text
        _CACHE[key] = ({"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"])
    return _CACHE[key]


def test_kelola_admin_lengkap_dan_log_tetap_ada(client):
    sup, me = _login(client, "ilham.sanusi@unp.ac.id")

    # tambah -> ubah -> reset sandi
    c = client.post("/api/admin/users", headers=sup, json={
        "name": "Admin Uji", "email": "uji.admin@unp.ac.id", "password": "SandiAwal#1", "role": "admin_akademik"})
    assert c.status_code == 201, c.text
    uid = c.json()["id"]

    u = client.patch(f"/api/admin/users/{uid}", headers=sup,
                     json={"name": "Admin Uji Baru", "role": "admin_kemahasiswaan", "is_active": True})
    assert u.status_code == 200 and u.json()["role"] == "admin_kemahasiswaan"
    assert client.patch(f"/api/admin/users/{uid}", headers=sup, json={"email": "ilham.sanusi@unp.ac.id"}).status_code == 409
    assert client.patch(f"/api/admin/users/{uid}", headers=sup, json={"role": "bukan_role"}).status_code == 422

    assert client.post(f"/api/admin/users/{uid}/reset-password", headers=sup, json={"password": "pendek"}).status_code == 422
    assert client.post(f"/api/admin/users/{uid}/reset-password", headers=sup, json={"password": "SandiBaru#22"}).status_code == 204

    # admin non-super tidak boleh mengelola akun
    non_super, _ = _login(client, "uji.admin@unp.ac.id", "SandiBaru#22")      # sekaligus bukti sandi baru berlaku
    assert client.delete(f"/api/admin/users/{me['id']}", headers=non_super).status_code == 403

    # akun uji melakukan sesuatu (login tercatat), lalu dihapus -> log-nya tetap ada
    assert client.delete(f"/api/admin/users/{uid}", headers=sup).status_code == 204
    logs = client.get("/api/admin/activity-logs?limit=200", headers=sup).json()
    jejak = [x for x in logs if x["user_email"] == "uji.admin@unp.ac.id"]
    assert jejak, "log akun yang dihapus harus tetap ada"
    assert all(x["user_id"] is None and x["user_name"] for x in jejak)
    assert client.post("/api/auth/login", json={"email": "uji.admin@unp.ac.id", "password": "SandiBaru#22"}).status_code == 401


def test_pengaman_super_admin(client):
    sup, me = _login(client, "ilham.sanusi@unp.ac.id")
    # tidak bisa menghapus / menonaktifkan diri sendiri
    assert client.delete(f"/api/admin/users/{me['id']}", headers=sup).status_code == 400
    assert client.patch(f"/api/admin/users/{me['id']}", headers=sup, json={"is_active": False}).status_code == 400
    assert client.delete("/api/admin/users/999999", headers=sup).status_code == 404


def test_bersihkan_log_lama(client):
    sup, _ = _login(client, "ilham.sanusi@unp.ac.id")
    with SessionLocal() as db:
        uid = db.scalar(select(User.id).where(User.email == "ilham.sanusi@unp.ac.id"))
        old = datetime.now(timezone.utc) - timedelta(days=400)
        db.add_all([AdminActivityLog(user_id=uid, action="LOGIN", entity_type="user", details="log lama", created_at=old)
                    for _ in range(3)])
        db.commit()
    before = client.get("/api/admin/activity-logs/count", headers=sup).json()["total"]

    assert client.delete("/api/admin/activity-logs?older_than_days=3", headers=sup).status_code == 422   # minimal 7 hari
    r = client.delete("/api/admin/activity-logs?older_than_days=365", headers=sup)
    assert r.status_code == 200 and r.json()["deleted"] == 3

    after = client.get("/api/admin/activity-logs/count", headers=sup).json()["total"]
    assert after == before - 3 + 1                                  # +1: pembersihan itu sendiri tercatat
    logs = client.get("/api/admin/activity-logs?action=BERSIHKAN_LOG", headers=sup).json()
    assert logs and "3 log" in logs[0]["details"]


def test_bersihkan_log_hanya_super_admin(client):
    sup, _ = _login(client, "ilham.sanusi@unp.ac.id")
    c = client.post("/api/admin/users", headers=sup, json={
        "name": "Bukan Super", "email": "bukan.super@unp.ac.id", "password": "SandiAwal#1", "role": "admin_akademik"})
    assert c.status_code == 201, c.text
    biasa, _ = _login(client, "bukan.super@unp.ac.id", "SandiAwal#1")
    assert client.delete("/api/admin/activity-logs?older_than_days=365", headers=biasa).status_code == 403
    assert client.get("/api/admin/activity-logs", headers=biasa).status_code == 200      # tetap boleh membaca


def test_hapus_log_terpilih_dan_pratinjau(client):
    sup, _ = _login(client, "ilham.sanusi@unp.ac.id")
    with SessionLocal() as db:
        uid = db.scalar(select(User.id).where(User.email == "ilham.sanusi@unp.ac.id"))
        old = AdminActivityLog(user_id=uid, action="LOGIN", entity_type="user", details="lama", created_at=datetime.now(timezone.utc) - timedelta(days=45))
        new = AdminActivityLog(user_id=uid, action="LOGIN", entity_type="user", details="baru", created_at=datetime.now(timezone.utc) - timedelta(days=2))
        db.add_all([old, new])
        db.commit()
        old_id, new_id = old.id, new.id

    prev = client.get("/api/admin/activity-logs/count?older_than_days=30", headers=sup).json()
    assert prev["matching"] >= 1 and prev["total"] >= prev["matching"]

    r = client.post("/api/admin/activity-logs/delete-selected", headers=sup, json={"ids": [old_id, new_id]})
    assert r.status_code == 200 and r.json() == {"deleted": 1, "skipped": 1}      # yang baru (2 hari) dilindungi
    with SessionLocal() as db:
        assert db.get(AdminActivityLog, old_id) is None
        assert db.get(AdminActivityLog, new_id) is not None

    assert client.delete("/api/admin/activity-logs?older_than_days=30", headers=sup).status_code == 200   # 1 bulan boleh
    assert client.post("/api/admin/activity-logs/delete-selected", headers=sup, json={"ids": []}).status_code == 422


def test_waktu_masuk_terakhir_tercatat(client):
    sup, me = _login(client, "ilham.sanusi@unp.ac.id")
    rows = client.get("/api/admin/users", headers=sup).json()
    mine = next(r for r in rows if r["id"] == me["id"])
    assert mine["last_login_at"] is not None                      # terisi saat login
    belum = [r for r in rows if r["email"] == "bukan.super@unp.ac.id"]
    assert all(r["last_login_at"] is not None for r in belum)     # akun yang sudah dipakai masuk juga tercatat
