"""Hak akses per peran admin: server harus menegakkan Matriks RBAC (bukan sekadar tampilan)."""
import pytest
from sqlalchemy import select

from app.db import SessionLocal
from app.models import User
from app.security import create_token
from scripts.seed_admins import DEFAULT_PASSWORD, seed_admins


def _hdr(email):
    with SessionLocal() as db:
        u = db.scalar(select(User).where(User.email == email))
        return {"Authorization": f"Bearer {create_token(u)}"}


@pytest.fixture(scope="module")
def roles(client):
    with SessionLocal() as db:
        seed_admins(db, password=DEFAULT_PASSWORD)
    sup = _hdr("ilham.sanusi@unp.ac.id")
    for email, role in (("auditor.rbac@unp.ac.id", "admin_auditor"), ("mutu.rbac@unp.ac.id", "admin_penjamin_mutu")):
        r = client.post("/api/admin/users", headers=sup,
                        json={"name": f"Uji {role}", "email": email, "password": "SandiUji#123", "role": role})
        assert r.status_code in (201, 409), r.text
    return {
        "super": sup,
        "akademik": _hdr("diah.pitaloka@unp.ac.id"),
        "kemahasiswaan": _hdr("hanna.fadilah@unp.ac.id"),
        "mutu": _hdr("mutu.rbac@unp.ac.id"),
        "auditor": _hdr("auditor.rbac@unp.ac.id"),
    }


def _blocked(r):
    return r.status_code == 403


def test_dokumen_hanya_super_dan_akademik(client, roles):
    for who in ("super", "akademik"):                                    # lolos gerbang (gagal di validasi isi = 422, bukan 403)
        assert not _blocked(client.post("/api/documents", headers=roles[who])), who
        assert not _blocked(client.post("/api/documents/1/verify", headers=roles[who])), who
    for who in ("kemahasiswaan", "mutu", "auditor"):
        for method, path in (("post", "/api/documents"), ("post", "/api/documents/batch"), ("patch", "/api/documents/1"),
                             ("patch", "/api/documents/1/status"), ("post", "/api/documents/1/verify"),
                             ("post", "/api/documents/1/revoke"), ("delete", "/api/documents/1"),
                             ("post", "/api/documents/maintenance/expire")):
            assert _blocked(getattr(client, method)(path, headers=roles[who])), (who, method, path)


def test_info_kampus_dan_faq_hanya_super_dan_kemahasiswaan(client, roles):
    ok = client.post("/api/faq", headers=roles["kemahasiswaan"], json={"question": "Uji RBAC FAQ?", "answer": "Jawaban uji RBAC."})
    assert ok.status_code == 201, ok.text
    fid = ok.json()["id"]
    for who in ("akademik", "mutu", "auditor"):
        assert _blocked(client.post("/api/faq", headers=roles[who], json={"question": "Tidak boleh?", "answer": "Tidak."})), who
        assert _blocked(client.patch(f"/api/faq/{fid}", headers=roles[who], json={"answer": "x"})), who
        assert _blocked(client.delete(f"/api/faq/{fid}", headers=roles[who])), who
        assert _blocked(client.post("/api/events", headers=roles[who])), who
        assert _blocked(client.post("/api/events/ig-sync", headers=roles[who])), who
        assert _blocked(client.delete("/api/events/1", headers=roles[who])), who
    assert not _blocked(client.post("/api/events", headers=roles["kemahasiswaan"]))
    assert client.delete(f"/api/faq/{fid}", headers=roles["super"]).status_code == 204


def test_laporan_pengguna_hanya_kemahasiswaan(client, roles):
    for who in ("super", "kemahasiswaan"):
        assert client.get("/api/support", headers=roles[who]).status_code == 200, who
    for who in ("akademik", "mutu", "auditor"):
        assert _blocked(client.get("/api/support", headers=roles[who])), who
        assert _blocked(client.patch("/api/support/1", headers=roles[who], json={"status": "selesai"})), who
    for who in roles:                                                     # lencana jumlah laporan di sidebar: semua admin boleh
        assert client.get("/api/support/stats", headers=roles[who]).status_code == 200, who


def test_evaluasi_super_akademik_dan_penjamin_mutu(client, roles):
    for who in ("super", "akademik", "mutu"):
        assert client.get("/api/eval/questions", headers=roles[who]).status_code == 200, who
    for who in ("kemahasiswaan", "auditor"):
        assert _blocked(client.get("/api/eval/questions", headers=roles[who])), who
        assert _blocked(client.post("/api/eval/runs", headers=roles[who], json={})), who


def test_baca_dan_ocr_terbuka_untuk_semua_admin(client, roles):
    for who in roles:
        assert client.get("/api/documents", headers=roles[who]).status_code == 200, who
        assert client.get("/api/dashboard/summary", headers=roles[who]).status_code == 200, who
        assert client.get("/api/admin/activity-logs", headers=roles[who]).status_code == 200, who
        # OCR boleh untuk ketiga peran (gagal karena dokumen tidak ada = 404/422, bukan 403)
        assert not _blocked(client.post("/api/documents/999999/ocr-text", headers=roles[who], json={"pages": ["x"]})), who


def test_kelola_admin_hanya_super(client, roles):
    for who in ("akademik", "kemahasiswaan", "mutu", "auditor"):
        assert _blocked(client.post("/api/admin/users", headers=roles[who],
                                    json={"name": "X Y", "email": "x.y@unp.ac.id", "password": "SandiUji#123", "role": "admin_akademik"})), who
        assert _blocked(client.delete("/api/admin/activity-logs?older_than_days=30", headers=roles[who])), who
    assert client.get("/api/admin/users", headers=roles["super"]).status_code == 200


def test_tanpa_login_atau_mahasiswa_ditolak(client, roles):
    assert client.post("/api/documents").status_code in (401, 403)
    assert client.get("/api/eval/questions").status_code in (401, 403)
