import pytest
from datetime import date
from sqlalchemy import select

from app.db import SessionLocal
from app.models import DocStatus, Document, Event, User, AdminActivityLog
from tests.conftest import make_pdf
from scripts.seed_admins import seed_admins, DEFAULT_PASSWORD


def test_revision_1_status_tidak_berlaku(client, admin):
    """Revisi 1: DocStatus.REVOKED = 'Tidak Berlaku', is_usable() abaikan dokumen,
    dan PATCH /api/documents/{id}/status berfungsi."""
    assert DocStatus.REVOKED.value == "Tidak Berlaku"

    # Buat dokumen uji
    pdf = make_pdf(["Peraturan Akademik UNP 2026\nPasal 1 Ketentuan Umum."])
    r = client.post(
        "/api/documents",
        headers=admin,
        data={"name": "Peraturan Uji Berlaku", "category": "Akademik"},
        files={"file": ("peraturan.pdf", pdf, "application/pdf")},
    )
    assert r.status_code == 201, r.text
    doc_id = r.json()["id"]

    # Verifikasi dokumen terlebih dahulu
    client.post(f"/api/documents/{doc_id}/verify", headers=admin)
    doc = client.get(f"/api/documents/{doc_id}", headers=admin).json()
    assert doc["status"] == "Terverifikasi"
    assert doc["usable"] is True

    # Ubah status menjadi 'Tidak Berlaku' via PATCH /api/documents/{id}/status
    patch_res = client.patch(
        f"/api/documents/{doc_id}/status",
        headers=admin,
        json={"status": "Tidak Berlaku", "status_note": "Digantikan SK Rektor terbaru"},
    )
    assert patch_res.status_code == 200, patch_res.text
    updated = patch_res.json()
    assert updated["status"] == "Tidak Berlaku"
    assert updated["status_note"] == "Digantikan SK Rektor terbaru"
    assert updated["usable"] is False

    # Pastikan method Document.is_usable() di database mengabaikan dokumen ini
    with SessionLocal() as db:
        d_db = db.get(Document, doc_id)
        assert d_db.status == DocStatus.REVOKED
        assert d_db.is_usable() is False

    # Pastikan tidak muncul di endpoint publik (/api/documents/public)
    public_docs = client.get("/api/documents/public").json()
    assert all(d["id"] != doc_id for d in public_docs)


def test_revision_2_audit_trail_created_by(client, admin):
    """Revisi 2: Dokumen dan Event mencatat created_by (uploader_id dan uploader_name)."""
    # 1. Dokumen
    pdf = make_pdf(["SK Rektor Audit Trail\nPasal 1 Uji coba audit trail."])
    r_doc = client.post(
        "/api/documents",
        headers=admin,
        data={"name": "SK Uji Audit Trail", "category": "Akademik"},
        files={"file": ("sk_audit.pdf", pdf, "application/pdf")},
    )
    assert r_doc.status_code == 201, r_doc.text
    doc_data = r_doc.json()
    assert doc_data["uploader_id"] is not None
    assert doc_data["uploader_name"] is not None

    with SessionLocal() as db:
        d = db.get(Document, doc_data["id"])
        assert d.created_by == doc_data["uploader_id"]
        assert d.uploader is not None
        assert d.uploader.name == doc_data["uploader_name"]

    # 2. Event (Info Kampus)
    r_ev = client.post(
        "/api/events",
        headers=admin,
        data={"text": "Pengumuman Kegiatan Mahasiswa UNP 2026", "topic": "berita"},
    )
    assert r_ev.status_code == 201, r_ev.text
    ev_data = r_ev.json()
    assert ev_data["uploader_id"] is not None
    assert ev_data["uploader_name"] is not None

    with SessionLocal() as db:
        ev = db.get(Event, ev_data["id"])
        assert ev.created_by == ev_data["uploader_id"]
        assert ev.uploader is not None
        assert ev.uploader.name == ev_data["uploader_name"]


def test_revision_3_multi_admin_dan_seed(client):
    """Revisi 3: 3 Akun Admin Resmi via Seeder dan Endpoint Kelola Admin."""
    with SessionLocal() as db:
        seeded = seed_admins(db, password=DEFAULT_PASSWORD)
    assert len(seeded) == 3

    roles_expected = {
        "ilham.sanusi@unp.ac.id": "super_admin",
        "diah.pitaloka@unp.ac.id": "admin_akademik",
        "hanna.fadilah@unp.ac.id": "admin_kemahasiswaan",
    }
    for item in seeded:
        assert roles_expected[item["email"]] == item["role"]

    # Login dengan super_admin (Ilham Sanusi)
    login1 = client.post("/api/auth/login", json={"email": "ilham.sanusi@unp.ac.id", "password": DEFAULT_PASSWORD})
    assert login1.status_code == 200
    token1 = login1.json()["access_token"]
    headers1 = {"Authorization": f"Bearer {token1}"}
    assert login1.json()["user"]["role"] == "super_admin"

    # Login dengan admin_akademik (Diah Pita Loka)
    login2 = client.post("/api/auth/login", json={"email": "diah.pitaloka@unp.ac.id", "password": DEFAULT_PASSWORD})
    assert login2.status_code == 200
    token2 = login2.json()["access_token"]
    headers2 = {"Authorization": f"Bearer {token2}"}
    assert login2.json()["user"]["role"] == "admin_akademik"

    # Login dengan admin_kemahasiswaan (Hanna Fadilah)
    login3 = client.post("/api/auth/login", json={"email": "hanna.fadilah@unp.ac.id", "password": DEFAULT_PASSWORD})
    assert login3.status_code == 200
    assert login3.json()["user"]["role"] == "admin_kemahasiswaan"

    # GET /api/admin/users -> Daftar semua admin beserta role
    res_list = client.get("/api/admin/users", headers=headers1)
    assert res_list.status_code == 200
    users = res_list.json()
    emails = [u["email"] for u in users]
    assert "ilham.sanusi@unp.ac.id" in emails
    assert "diah.pitaloka@unp.ac.id" in emails
    assert "hanna.fadilah@unp.ac.id" in emails

    # POST /api/admin/users oleh super_admin -> Berhasil
    new_admin_payload = {
        "email": "admin.baru@unp.ac.id",
        "name": "Admin Baru Akademik",
        "password": "PasswordAman123!",
        "role": "admin_akademik",
    }
    create_res = client.post("/api/admin/users", headers=headers1, json=new_admin_payload)
    assert create_res.status_code == 201
    created_user = create_res.json()
    assert created_user["email"] == "admin.baru@unp.ac.id"
    assert created_user["role"] == "admin_akademik"

    # POST /api/admin/users oleh non-super_admin (Diah Pita Loka) -> Ditolak 403
    forbidden_res = client.post(
        "/api/admin/users",
        headers=headers2,
        json={"email": "hacker@unp.ac.id", "name": "Fake Admin", "password": "PasswordAman123!", "role": "super_admin"},
    )
    assert forbidden_res.status_code == 403


def test_revision_4_admin_activity_logs(client):
    """Revisi 4: Sistem Log Aktivitas Admin (Audit Log) dan endpoint /api/admin/activity-logs."""
    # Login dengan super_admin (Ilham Sanusi)
    login_res = client.post("/api/auth/login", json={"email": "ilham.sanusi@unp.ac.id", "password": DEFAULT_PASSWORD})
    assert login_res.status_code == 200
    admin_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}
    admin_id = login_res.json()["user"]["id"]

    # 1. Buat dan hapus FAQ untuk memicu log
    faq_res = client.post(
        "/api/faq",
        headers=admin_headers,
        json={"question": "Apakah ini pertanyaan FAQ audit?", "answer": "Ya, untuk keperluan pengujian log audit."},
    )
    assert faq_res.status_code == 201
    faq_id = faq_res.json()["id"]

    client.patch(
        f"/api/faq/{faq_id}",
        headers=admin_headers,
        json={"answer": "Jawaban diperbarui."},
    )

    client.delete(f"/api/faq/{faq_id}", headers=admin_headers)

    # 2. Periksa endpoint GET /api/admin/activity-logs
    logs_res = client.get("/api/admin/activity-logs", headers=admin_headers)
    assert logs_res.status_code == 200
    logs = logs_res.json()
    assert len(logs) > 0

    actions = [l["action"] for l in logs]
    assert "LOGIN" in actions
    assert "TAMBAH_FAQ" in actions
    assert "UBAH_FAQ" in actions
    assert "HAPUS_FAQ" in actions

    # 3. Filter berdasarkan action
    filtered_action = client.get("/api/admin/activity-logs?action=TAMBAH_FAQ", headers=admin_headers).json()
    assert all(l["action"] == "TAMBAH_FAQ" for l in filtered_action)

    # 4. Filter berdasarkan user_id
    filtered_user = client.get(f"/api/admin/activity-logs?user_id={admin_id}", headers=admin_headers).json()
    assert all(l["user_id"] == admin_id for l in filtered_user)

    # 5. Pagination limit & offset
    paginated = client.get("/api/admin/activity-logs?limit=2&offset=0", headers=admin_headers).json()
    assert len(paginated) <= 2

