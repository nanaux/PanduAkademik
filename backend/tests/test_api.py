from datetime import date, timedelta

from tests.conftest import make_pdf

TA_PDF = make_pdf([
    "BAB I\nKETENTUAN UMUM\nPasal 1\nPedoman ini mengatur pelaksanaan tugas akhir mahasiswa.",
    "BAB II\nPERSYARATAN\nPasal 5\nMahasiswa dapat mengambil tugas akhir apabila telah lulus\n"
    "paling sedikit 120 SKS dengan IPK minimal 2.00 dan tidak memiliki nilai E.\n"
    "Pasal 6\nPendaftaran tugas akhir dilakukan melalui portal akademik resmi.",
])


def upload(client, admin, pdf, **form):
    data = {"name": "Pedoman TA", "category": "Tugas Akhir", "version": "V.2", **form}
    return client.post("/api/documents", headers=admin, data=data,
                       files={"file": ("ta.pdf", pdf, "application/pdf")})


def test_auth(client, admin):
    assert client.post("/api/auth/login", json={"email": "admin@test.id", "password": "x"}).status_code == 401
    assert client.get("/api/documents").status_code == 401
    assert client.get("/api/auth/me", headers=admin).json()["role"] == "admin"


def test_full_flow(client, admin):
    r = upload(client, admin, TA_PDF)
    assert r.status_code == 201, r.text
    doc = client.get(f"/api/documents/{r.json()['id']}", headers=admin).json()
    assert doc["ingest_status"] == "selesai" and doc["pages"] == 2 and doc["chunk_count"] > 0
    assert doc["status"] == "Menunggu Validasi"
    tok = admin["Authorization"].split()[1]
    assert client.get(f"/api/documents/{doc['id']}/admin-file?token={tok}").status_code == 200
    assert client.get(f"/api/documents/{doc['id']}/admin-file?token=salah").status_code == 401

    chunks = client.get(f"/api/documents/{doc['id']}/chunks", headers=admin).json()
    assert any(c["section"] == "Pasal 5" and c["page"] == 2 for c in chunks), chunks

    q = {"question": "Berapa SKS minimal untuk mengambil tugas akhir?"}
    # belum terverifikasi -> wajib menolak
    a = client.post("/api/chat/ask", json=q).json()
    assert a["refused"]

    assert client.post(f"/api/documents/{doc['id']}/verify", headers=admin).json()["status"] == "Terverifikasi"
    a = client.post("/api/chat/ask", json=q).json()
    assert not a["refused"], a
    assert "120 SKS" in a["answer"]
    c = a["citations"][0]
    assert c["document_name"] == "Pedoman TA" and c["page"] == 2 and c["section"] == "Pasal 5"

    # di luar dokumen -> tolak
    a = client.post("/api/chat/ask", json={"question": "Kapan jadwal wisuda periode Desember?"}).json()
    assert a["refused"]

    # publik hanya melihat dokumen yang berlaku
    assert [d["name"] for d in client.get("/api/documents/public").json()] == ["Pedoman TA"]
    assert client.post(f"/api/chat/{a['log_id']}/feedback", json={"value": -1}).status_code == 204

    s = client.get("/api/dashboard/summary", headers=admin).json()
    assert s["questions"] == 3 and s["refused"] == 2

    # revoke -> tidak lagi dipakai
    client.post(f"/api/documents/{doc['id']}/revoke", headers=admin)
    assert client.post("/api/chat/ask", json=q).json()["refused"]


def test_duplicate_and_validation(client, admin):
    pdf = make_pdf(["Pasal 1\nPengumuman jadwal KRS semester ganjil dibuka tanggal 1 Agustus."])
    r = upload(client, admin, pdf, name="Pengumuman KRS", doc_type="pengumuman")
    assert r.status_code == 422  # pengumuman wajib valid_until
    r = upload(client, admin, pdf, name="Pengumuman KRS", doc_type="pengumuman",
               valid_until=str(date.today() + timedelta(days=3)))
    assert r.status_code == 201
    assert upload(client, admin, pdf, name="dup").status_code == 409
    assert client.post("/api/documents", headers=admin, data={"name": "x"},
                       files={"file": ("a.pdf", b"bukan pdf", "application/pdf")}).status_code == 415


def test_auto_expire(client, admin):
    from app.db import SessionLocal
    from app.models import Document
    from app.services.registry import expire_outdated
    pdf = make_pdf(["Pasal 1\nPengumuman batas pembayaran UKT adalah tanggal 20 Januari."])
    r = upload(client, admin, pdf, name="Pengumuman UKT", doc_type="pengumuman",
               valid_until=str(date.today() + timedelta(days=1)))
    did = r.json()["id"]
    client.post(f"/api/documents/{did}/verify", headers=admin)
    with SessionLocal() as db:
        assert expire_outdated(db, today=date.today() + timedelta(days=5)) >= 1
        assert db.get(Document, did).status.value == "Kedaluwarsa"


def test_supersede(client, admin):
    v1 = upload(client, admin, make_pdf(["Pasal 1\nCuti akademik paling lama dua semester."]),
                name="Pedoman Cuti", version="V.1").json()
    client.post(f"/api/documents/{v1['id']}/verify", headers=admin)
    v2 = upload(client, admin, make_pdf(["Pasal 1\nCuti akademik paling lama empat semester."]),
                name="Pedoman Cuti", version="V.2", supersedes_id=str(v1["id"])).json()
    client.post(f"/api/documents/{v2['id']}/verify", headers=admin)
    assert client.get(f"/api/documents/{v1['id']}", headers=admin).json()["status"] == "Tidak Berlaku"


def test_eval_run(client, admin):
    client.post("/api/eval/questions", headers=admin,
                json={"question": "Berapa lama cuti akademik paling lama?", "should_refuse": False})
    client.post("/api/eval/questions", headers=admin,
                json={"question": "Siapa rektor UNP saat ini?", "should_refuse": True})
    r = client.post("/api/eval/runs", headers=admin, json={}).json()
    assert r["summary"]["n"] == 2 and r["summary"]["refusal_accuracy"] == 1.0
    ab = client.post("/api/eval/runs", headers=admin, json={"use_grounding_gate": False}).json()
    assert ab["config"]["use_grounding_gate"] is False


def test_ocr_text_ingest(client, admin):
    from reportlab.pdfgen import canvas
    import io
    buf = io.BytesIO(); c = canvas.Canvas(buf); c.rect(10, 10, 50, 50); c.showPage(); c.save()
    r = upload(client, admin, buf.getvalue(), name="Scan Yudisium").json()
    r = client.get(f"/api/documents/{r['id']}", headers=admin).json()
    assert r["ingest_status"] == "gagal"
    r = client.post(f"/api/documents/{r['id']}/ocr-text", headers=admin,
                    json={"pages": ["Pasal 3\nYudisium dilaksanakan setiap akhir bulan oleh fakultas."]}).json()
    assert r["ingest_status"] == "selesai" and r["chunk_count"] == 1


def test_rate_limit(client, monkeypatch):
    from app import ratelimit
    from app.config import get_settings
    ratelimit.reset()
    monkeypatch.setattr(get_settings(), "chat_rate_per_minute", 2)
    codes = [client.post("/api/chat/ask", json={"question": "apa itu yudisium?"}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    ratelimit.reset()


def test_login_rate_limit(client, monkeypatch):
    from app import ratelimit
    from app.config import get_settings
    ratelimit.reset()
    monkeypatch.setattr(get_settings(), "login_rate_per_15min", 3)
    codes = [client.post("/api/auth/login", json={"email": "x@y.z", "password": "a"}).status_code for _ in range(4)]
    assert codes == [401, 401, 401, 429]
    ratelimit.reset()


def test_skip_pages(client, admin):
    pdf = make_pdf(["Sampul dokumen beasiswa", "Pasal 1\nBeasiswa diberikan kepada mahasiswa berprestasi akademik.",
                    "Lampiran iklan perusahaan percetakan dan kontak telepon."])
    r = upload(client, admin, pdf, name="Pedoman Beasiswa", skip_pages="1,3").json()
    chunks = client.get(f"/api/documents/{r['id']}/chunks", headers=admin).json()
    assert {c["page"] for c in chunks} == {2}
    assert upload(client, admin, make_pdf(["x" * 50]), name="y", skip_pages="abc").status_code == 422


def test_openai_provider_and_failure(client, admin, monkeypatch):
    """Simulasi API kompatibel OpenAI (tanpa jaringan): jawaban normal & API mati -> menolak, bukan error 500."""
    import httpx
    from app.config import get_settings
    from app import ratelimit
    ratelimit.reset()
    s = get_settings()
    monkeypatch.setattr(s, "llm_provider", "openai")

    def fake_post(url, json=None, **kw):
        content = json["messages"][-1]["content"]
        if "Balas JSON saja" in content:
            out = '{"score": 0.9}'
        else:
            out = "Cuti akademik paling lama empat semester [1]."
        return httpx.Response(200, json={"choices": [{"message": {"content": out}}]},
                              request=httpx.Request("POST", url))
    monkeypatch.setattr(httpx, "post", fake_post)
    a = client.post("/api/chat/ask", json={"question": "Berapa lama cuti akademik paling lama?"}).json()
    assert not a["refused"] and a["citations"][0]["document_name"] == "Pedoman Cuti"

    def broken(*a, **k):
        raise httpx.ConnectTimeout("timeout")
    monkeypatch.setattr(httpx, "post", broken)
    a = client.post("/api/chat/ask", json={"question": "Berapa lama cuti akademik paling lama?"}).json()
    assert a["refused"] and a["refusal_reason"] == "layanan_model_gagal"


def test_ragas_script_offline(client, admin, tmp_path, monkeypatch):
    from scripts import ragas_eval
    client.post("/api/eval/questions", headers=admin,
                json={"question": "Berapa lama cuti akademik paling lama?",
                      "expected_answer": "Cuti akademik paling lama empat semester"})
    run = client.post("/api/eval/runs", headers=admin, json={}).json()
    monkeypatch.chdir(tmp_path)
    ragas_eval.main(run["run_id"], use_ragas=False)
    s = client.get(f"/api/eval/runs/{run['run_id']}", headers=admin).json()["summary"]
    assert s["answer_accuracy"] is not None
    assert (tmp_path / f"eval_run_{run['run_id']}.csv").exists()


# ---------- Batas unggah, ZIP batch, endpoint pendukung frontend ----------

def _zip(files: dict[str, bytes]) -> bytes:
    import io
    import zipfile
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return buf.getvalue()


def test_public_config(client):
    r = client.get("/api/config/public").json()
    assert r["uploads"]["document"]["max_bytes"] == 100 * 1024 * 1024
    assert r["uploads"]["archive"]["max_entries"] == 50


def test_upload_limit(client, admin, monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "max_upload_mb", 1)
    big = b"%PDF-1.4\n" + b"0" * (1024 * 1024 + 10)
    r = client.post("/api/documents", headers=admin, data={"name": "Besar"},
                    files={"file": ("besar.pdf", big, "application/pdf")})
    assert r.status_code == 413 and "1 MB" in r.json()["detail"]


def test_batch_zip(client, admin):
    a = make_pdf(["Pasal 1\nKuliah kerja nyata dilaksanakan pada semester tujuh."])
    b = make_pdf(["Pasal 2\nSeminar proposal dihadiri minimal dua dosen penguji."])
    payload = _zip({
        "Pedoman_KKN-2026.pdf": a,
        "folder/Panduan Seminar.pdf": b,
        "folder/salinan.pdf": b,              # duplikat isi -> dilewati
        "catatan.txt": b"bukan pdf",          # bukan PDF -> dilewati
        "palsu.pdf": b"tidak berisi pdf",     # ekstensi PDF, isi bukan -> dilewati
        "__MACOSX/._Pedoman.pdf": b"x",       # sampah macOS -> diabaikan
    })
    r = client.post("/api/documents/batch", headers=admin, data={"category": "Pedoman"},
                    files={"file": ("paket.zip", payload, "application/zip")})
    assert r.status_code == 201, r.text
    body = r.json()
    names = sorted(d["name"] for d in body["created"])
    assert names == ["Panduan Seminar", "Pedoman KKN 2026"]
    assert all(d["status"] == "Menunggu Validasi" and d["category"] == "Pedoman" for d in body["created"])
    reasons = {s["file"]: s["reason"] for s in body["skipped"]}
    assert "catatan.txt" in reasons and "palsu.pdf" in reasons and "salinan.pdf" in reasons
    assert not any("MACOSX" in f for f in reasons)

    # ZIP yang sama diunggah ulang: semua sudah terdaftar
    again = client.post("/api/documents/batch", headers=admin,
                        files={"file": ("paket.zip", payload, "application/zip")})
    assert again.status_code == 201 and again.json()["created"] == []


def test_batch_rejects_bad_zip(client, admin):
    r = client.post("/api/documents/batch", headers=admin,
                    files={"file": ("x.zip", b"bukan zip sama sekali", "application/zip")})
    assert r.status_code == 415
    r = client.post("/api/documents/batch", headers=admin,
                    files={"file": ("x.zip", _zip({"a.txt": b"halo"}), "application/zip")})
    assert r.status_code == 422


def test_dashboard_activity_and_summary(client, admin):
    s = client.get("/api/dashboard/summary", headers=admin).json()
    assert "expiring_soon" in s and "eval_questions" in s
    events = client.get("/api/dashboard/activity", headers=admin).json()
    assert events and {"at", "kind", "text", "status"} <= set(events[0])
    assert client.get("/api/dashboard/activity").status_code == 401


def test_profile_password_and_system(client):
    from app import ratelimit
    ratelimit.reset()
    tok = client.post("/api/auth/login", json={"email": "admin@test.id", "password": "rahasia"}).json()["access_token"]
    h = {"Authorization": f"Bearer {tok}"}
    assert client.patch("/api/auth/me", headers=h, json={"name": "Bu Rina"}).json()["name"] == "Bu Rina"
    assert client.post("/api/auth/password", headers=h,
                       json={"current_password": "salah", "new_password": "baru-12345"}).status_code == 400
    assert client.post("/api/auth/password", headers=h,
                       json={"current_password": "rahasia", "new_password": "pendek"}).status_code == 422
    assert client.post("/api/auth/password", headers=h,
                       json={"current_password": "rahasia", "new_password": "baru-12345"}).status_code == 204
    assert client.post("/api/auth/login", json={"email": "admin@test.id", "password": "baru-12345"}).status_code == 200
    # kembalikan kata sandi awal (7 karakter, di bawah minimum endpoint) langsung lewat DB
    from app.db import SessionLocal
    from app.models import User
    from app.security import hash_password
    with SessionLocal() as db:
        u = db.query(User).filter_by(email="admin@test.id").one()
        u.password_hash = hash_password("rahasia")
        db.commit()
    sysinfo = client.get("/api/dashboard/system", headers=h).json()
    assert sysinfo["llm_provider"] == "fake" and sysinfo["max_upload_mb"] == 100


def test_faq_crud(client, admin):
    public = client.get("/api/faq").json()
    assert len(public) >= 1                                   # seeded on startup
    r = client.post("/api/faq", headers=admin, json={"question": "Kapan admin membalas?", "answer": "Pada hari kerja.",
                                                     "category": "Layanan", "is_published": False})
    assert r.status_code == 201
    fid = r.json()["id"]
    assert fid not in [f["id"] for f in client.get("/api/faq").json()]      # hidden from students
    assert fid in [f["id"] for f in client.get("/api/faq/all", headers=admin).json()]
    assert client.patch(f"/api/faq/{fid}", headers=admin, json={"is_published": True}).json()["is_published"]
    assert fid in [f["id"] for f in client.get("/api/faq").json()]
    assert client.post("/api/faq", json={"question": "tanpa login", "answer": "harus ditolak"}).status_code == 401
    assert client.delete(f"/api/faq/{fid}", headers=admin).status_code == 204
    assert client.patch(f"/api/faq/{fid}", headers=admin, json={"category": "x"}).status_code == 404



def test_student_login_required(client, monkeypatch):
    from app import ratelimit
    from app.config import get_settings
    ratelimit.reset()
    s = get_settings()
    monkeypatch.setattr(s, "require_student_login", True)
    q = {"question": "Berapa SKS minimal untuk tugas akhir?"}

    assert client.get("/api/config/public").json()["auth"]["student_login_required"] is True
    assert client.post("/api/chat/ask", json=q).status_code == 401           # belum masuk

    r = client.post("/api/auth/register", json={"name": "Sari", "email": "Sari@Mail.com", "password": "rahasia-123"})
    assert r.status_code == 201 and r.json()["user"]["role"] == "mahasiswa"
    assert r.json()["user"]["email"] == "sari@mail.com"
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.post("/api/auth/register", json={"name": "Sari", "email": "sari@mail.com",
                                                   "password": "rahasia-123"}).status_code == 409
    assert client.post("/api/auth/login", json={"email": "sari@mail.com", "password": "rahasia-123"}).status_code == 200

    a = client.post("/api/chat/ask", json=q, headers=h)
    assert a.status_code == 200
    assert client.post(f"/api/chat/{a.json()['log_id']}/feedback", json={"value": 1}, headers=h).status_code == 204

    # pertanyaan tidak dikaitkan ke akun
    from app.db import SessionLocal
    from app.models import QueryLog
    with SessionLocal() as db:
        assert not hasattr(QueryLog, "user_id")
        assert db.get(QueryLog, a.json()["log_id"]).question == q["question"]

    # mahasiswa tidak bisa memakai endpoint admin
    assert client.get("/api/documents", headers=h).status_code == 403
    assert client.get("/api/auth/me", headers=h).json()["role"] == "mahasiswa"

    # pembatasan domain email kampus
    monkeypatch.setattr(s, "allowed_email_domains", "student.unp.ac.id")
    assert client.post("/api/auth/register", json={"name": "Budi", "email": "budi@gmail.com",
                                                   "password": "rahasia-123"}).status_code == 403
    assert client.post("/api/auth/register", json={"name": "Budi", "email": "budi@student.unp.ac.id",
                                                   "password": "rahasia-123"}).status_code == 201
    assert client.post("/api/auth/register", json={"name": "X", "email": "bukan-email",
                                                   "password": "rahasia-123"}).status_code == 422
    ratelimit.reset()


def _student(client, email):
    r = client.post("/api/auth/register", json={"name": "Mhs", "email": email, "password": "rahasia-123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_private_documents(client):
    from app import ratelimit
    from app.db import SessionLocal
    from app.models import QueryLog
    ratelimit.reset()
    a, b = _student(client, "ani@test.id"), _student(client, "budi@test.id")
    pdf = make_pdf(["Catatan Pribadi Ani\nJadwal konsultasi skripsi dengan dosen pembimbing setiap hari Kamis pukul 10 pagi."])

    assert client.post("/api/my-documents", files={"file": ("x.pdf", pdf, "application/pdf")}).status_code == 401
    r = client.post("/api/my-documents", headers=a, files={"file": ("catatan_ani.pdf", pdf, "application/pdf")})
    assert r.status_code == 201, r.text
    did = r.json()["id"]
    doc = client.get(f"/api/my-documents/{did}", headers=a).json()
    assert doc["ingest_status"] == "selesai" and doc["chunk_count"] >= 1 and doc["name"] == "catatan ani"

    # pemilik bisa bertanya; jawaban & sitasi berasal dari dokumennya
    with SessionLocal() as db:
        logs_before = db.query(QueryLog).count()
    ans = client.post(f"/api/my-documents/{did}/ask", headers=a,
                      json={"question": "Kapan jadwal konsultasi skripsi dengan dosen pembimbing?"}).json()
    assert not ans["refused"], ans
    assert "Kamis" in ans["answer"] and ans["log_id"] is None
    assert ans["citations"][0]["private"] is True and ans["citations"][0]["status"] == "Dokumen Anda"
    with SessionLocal() as db:
        assert db.query(QueryLog).count() == logs_before      # tidak dicatat

    # orang lain: tidak bisa melihat, bertanya, mengunduh, atau menghapus (404, bukan 403)
    assert client.get(f"/api/my-documents/{did}", headers=b).status_code == 404
    assert client.post(f"/api/my-documents/{did}/ask", headers=b, json={"question": "jadwal konsultasi?"}).status_code == 404
    assert client.get(f"/api/my-documents/{did}/file", headers=b).status_code == 404
    assert client.delete(f"/api/my-documents/{did}", headers=b).status_code == 404
    assert client.get(f"/api/my-documents/{did}", headers=a).status_code == 200   # masih ada
    assert client.get("/api/my-documents", headers=b).json() == []

    # isi dokumen pribadi tidak pernah dipakai untuk chat umum
    pub = client.post("/api/chat/ask", headers=a, json={"question": "Kapan jadwal konsultasi skripsi hari Kamis pukul 10?"}).json()
    assert all(not c.get("private") for c in pub["citations"])
    assert "Kamis pukul 10" not in pub["answer"]

    tok = a["Authorization"].split()[1]
    assert client.get(f"/api/my-documents/{did}/file?token={tok}").status_code == 200

    # unggah ulang berkas yang sama -> dokumen yang sama
    again = client.post("/api/my-documents", headers=a, files={"file": ("lagi.pdf", pdf, "application/pdf")}).json()
    assert again["id"] == did

    assert client.delete(f"/api/my-documents/{did}", headers=a).status_code == 204
    assert client.get(f"/api/my-documents/{did}", headers=a).status_code == 404
    ratelimit.reset()


def test_private_documents_expire_and_limit(client, monkeypatch):
    from datetime import datetime, timedelta, timezone
    from app import ratelimit
    from app.config import get_settings
    from app.db import SessionLocal
    from app.models import UserDocument
    ratelimit.reset()
    h = _student(client, "citra@test.id")
    monkeypatch.setattr(get_settings(), "max_user_documents", 1)
    one = client.post("/api/my-documents", headers=h,
                      files={"file": ("a.pdf", make_pdf(["Dokumen pertama berisi catatan kuliah statistika."]), "application/pdf")})
    assert one.status_code == 201
    two = client.post("/api/my-documents", headers=h,
                      files={"file": ("b.pdf", make_pdf(["Dokumen kedua berisi catatan kuliah kalkulus."]), "application/pdf")})
    assert two.status_code == 409 and "Maksimal 1" in two.json()["detail"]
    with SessionLocal() as db:
        d = db.get(UserDocument, one.json()["id"])
        d.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    assert client.get("/api/my-documents", headers=h).json() == []           # kedaluwarsa -> terhapus
    with SessionLocal() as db:
        assert db.get(UserDocument, one.json()["id"]) is None
    ratelimit.reset()


def test_private_document_summary_uses_private_prompt(client, monkeypatch):
    """Permintaan ringkasan atas PDF pribadi: konteks diambil dari seluruh dokumen, prompt khusus dokumen pribadi."""
    import httpx
    from app import ratelimit
    from app.config import get_settings
    ratelimit.reset()
    h = _student(client, "dewi@test.id")
    pdf = make_pdf(["Bab 1\nLatar belakang penelitian tentang irigasi sawah di Sumatera Barat.",
                    "Bab 2\nMetode survei terhadap 40 petani di Kabupaten Agam.",
                    "Bab 3\nHasil: debit air turun 20 persen pada musim kemarau."])
    did = client.post("/api/my-documents", headers=h, files={"file": ("skripsi.pdf", pdf, "application/pdf")}).json()["id"]

    seen = {}
    def fake_post(url, json=None, **kw):
        seen["system"] = json["messages"][0]["content"]
        seen["user"] = json["messages"][-1]["content"]
        return httpx.Response(200, json={"choices": [{"message": {"content": "Penelitian irigasi di Agam [1] [3]."}}]},
                              request=httpx.Request("POST", url))
    monkeypatch.setattr(get_settings(), "llm_provider", "openai")
    monkeypatch.setattr(httpx, "post", fake_post)
    a = client.post(f"/api/my-documents/{did}/ask", headers=h, json={"question": "Tolong ringkas dokumen ini"}).json()
    assert not a["refused"], a
    assert "DIUNGGAH SENDIRI" in seen["system"]
    assert "Agam" in seen["user"] and "kemarau" in seen["user"]       # konteks mencakup awal sampai akhir
    assert all(c["private"] for c in a["citations"])
    ratelimit.reset()


def test_conversation_history(client):
    from app import ratelimit
    ratelimit.reset()
    a, b = _student(client, "eka@test.id"), _student(client, "fajar@test.id")
    assert client.get("/api/conversations").status_code == 401
    msgs = [{"role": "user", "content": "Kapan KRS semester genap dibuka?"},
            {"role": "assistant", "content": "Pengisian KRS semester genap 6–23 Januari 2027 [1].",
             "meta": {"citations": [{"documentName": "Kalender Akademik", "page": 2}], "logId": 3}}]
    c = client.post("/api/conversations", headers=a, json={"messages": msgs}).json()
    assert c["title"] == "Kapan KRS semester genap dibuka?" and len(c["messages"]) == 2
    assert c["messages"][1]["meta"]["citations"][0]["page"] == 2

    s = client.post(f"/api/conversations/{c['id']}/messages", headers=a,
                    json={"messages": [{"role": "user", "content": "Kalau semester ganjil?"}]}).json()
    assert s["message_count"] == 3
    listed = client.get("/api/conversations", headers=a).json()
    assert listed[0]["id"] == c["id"] and listed[0]["preview"] == "Kalau semester ganjil?"
    assert client.get("/api/conversations?q=KRS", headers=a).json()[0]["id"] == c["id"]

    # orang lain tidak bisa melihat, menambah, mengganti judul, atau menghapus
    assert client.get("/api/conversations", headers=b).json() == []
    assert client.get(f"/api/conversations/{c['id']}", headers=b).status_code == 404
    assert client.post(f"/api/conversations/{c['id']}/messages", headers=b,
                       json={"messages": [{"role": "user", "content": "x"}]}).status_code == 404
    assert client.delete(f"/api/conversations/{c['id']}", headers=b).status_code == 404

    assert client.patch(f"/api/conversations/{c['id']}", headers=a, json={"title": "Jadwal KRS"}).json()["title"] == "Jadwal KRS"
    assert client.post("/api/conversations", headers=a, json={"messages": [{"role": "robot", "content": "x"}]}).status_code == 422

    client.post("/api/conversations", headers=a, json={"messages": msgs})
    assert len(client.get("/api/conversations", headers=a).json()) == 2
    assert client.delete("/api/conversations", headers=a).status_code == 204
    assert client.get("/api/conversations", headers=a).json() == []
    ratelimit.reset()


def test_delete_own_account(client):
    from app import ratelimit
    from app.db import SessionLocal
    from app.models import Conversation, User, UserDocument
    ratelimit.reset()
    h = _student(client, "gita@test.id")
    client.post("/api/conversations", headers=h, json={"messages": [{"role": "user", "content": "halo"}]})
    client.post("/api/my-documents", headers=h, files={"file": ("c.pdf", make_pdf(["Catatan pribadi Gita tentang jadwal sidang."]), "application/pdf")})
    assert client.request("DELETE", "/api/auth/me", headers=h, json={"password": "salah"}).status_code == 400
    assert client.request("DELETE", "/api/auth/me", headers=h, json={"password": "rahasia-123"}).status_code == 204
    with SessionLocal() as db:
        assert db.query(User).filter_by(email="gita@test.id").count() == 0
        assert db.query(Conversation).count() == db.query(Conversation).join(User, User.id == Conversation.owner_id).count()
        assert db.query(UserDocument).count() == db.query(UserDocument).join(User, User.id == UserDocument.owner_id).count()
    assert client.post("/api/auth/login", json={"email": "gita@test.id", "password": "rahasia-123"}).status_code == 401
    ratelimit.reset()


# ---------- Dokumen Word (.docx) ----------

def make_docx(pages: list[str], macro: bool = False, table: bool = True) -> bytes:
    """.docx minimal (tanpa python-docx): tiap item = satu halaman, dipisah page break."""
    import io
    import zipfile
    from xml.sax.saxutils import escape
    body = []
    for i, page in enumerate(pages):
        if i:
            body.append('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
        for line in page.split("\n"):
            body.append(f"<w:p><w:r><w:t xml:space=\"preserve\">{escape(line)}</w:t></w:r></w:p>")
    if table:
        body.append("<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Kegiatan</w:t></w:r></w:p></w:tc>"
                    "<w:tc><w:p><w:r><w:t>Tanggal</w:t></w:r></w:p></w:tc></w:tr></w:tbl>")
    xml = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
           '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
           f'<w:body>{"".join(body)}</w:body></w:document>')
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", "<Types/>")
        z.writestr("word/document.xml", xml)
        if macro:
            z.writestr("word/vbaProject.bin", b"x")
    return buf.getvalue()


DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def test_upload_docx(client, admin):
    from app.rag.docx_text import extract_docx_pages  # noqa: F401  (modul harus bisa diimpor)
    word = make_docx(["Pasal 1\nPedoman cuti akademik mahasiswa.",
                      "Pasal 4\nCuti akademik diberikan paling lama dua semester selama masa studi."])
    r = client.post("/api/documents", headers=admin, data={"name": "Pedoman Cuti Berkas Word", "category": "Akademik"},
                    files={"file": ("cuti.docx", word, DOCX_MIME)})
    assert r.status_code == 201, r.text
    doc = client.get(f"/api/documents/{r.json()['id']}", headers=admin).json()
    assert doc["ingest_status"] == "selesai" and doc["pages"] == 2 and doc["file_type"] == "docx"
    chunks = client.get(f"/api/documents/{doc['id']}/chunks", headers=admin).json()
    assert any(c["section"] == "Pasal 4" and c["page"] == 2 for c in chunks), chunks
    assert any("Kegiatan | Tanggal" in c["text"] for c in chunks)     # isi tabel ikut terbaca

    # file Word diunduh, bukan dibuka di browser
    tok = admin["Authorization"].split()[1]
    f = client.get(f"/api/documents/{doc['id']}/admin-file?token={tok}")
    assert f.status_code == 200 and f.headers["content-type"].startswith(DOCX_MIME)
    assert f.headers["content-disposition"].startswith("attachment")

    client.post(f"/api/documents/{doc['id']}/verify", headers=admin)
    a = client.post("/api/chat/ask", json={"question": "Cuti akademik Word diberikan paling lama tiga semester selama masa studi"}).json()
    assert not a["refused"], a
    # dokumen lain dari tes sebelumnya (satu database bersama) boleh ikut dikutip; yang penting Word ini terkutip benar
    mine = [c for c in a["citations"] if c["document_id"] == doc["id"]]
    assert mine and mine[0]["file_type"] == "docx" and mine[0]["page"] == 2, a["citations"]


def test_docx_rejections(client, admin):
    def post(name, data):
        return client.post("/api/documents", headers=admin, data={"name": "X"},
                           files={"file": (name, data, DOCX_MIME)})
    assert post("lama.doc", b"\xd0\xcf\x11\xe0").status_code == 415            # .doc lama
    assert post("bukan.docx", _zip({"a.txt": b"halo"})).status_code == 415     # ZIP biasa
    assert post("makro.docx", make_docx(["Pasal 1\nIsi."], macro=True)).status_code == 415
    assert post("teks.txt", b"halo").status_code == 415
    kosong = post("kosong.docx", make_docx([""], table=False))
    assert kosong.status_code == 201
    d = client.get(f"/api/documents/{kosong.json()['id']}", headers=admin).json()
    assert d["ingest_status"] == "gagal" and "Word" in d["ingest_error"]


def test_batch_zip_with_docx(client, admin):
    payload = _zip({"Aturan_Wisuda.docx": make_docx(["Pasal 1\nWisuda dilaksanakan empat kali setahun."]),
                    "Catatan.pdf": make_pdf(["Pasal 9\nKartu rencana studi diisi setiap semester."]),
                    "palsu.docx": b"bukan word"})
    r = client.post("/api/documents/batch", headers=admin, files={"file": ("p.zip", payload, "application/zip")})
    assert r.status_code == 201, r.text
    body = r.json()
    assert sorted(d["name"] for d in body["created"]) == ["Aturan Wisuda", "Catatan"]
    assert [s["file"] for s in body["skipped"]] == ["palsu.docx"]


def test_private_docx(client):
    from app import ratelimit
    ratelimit.reset()
    s = _student(client, "dina@test.id")
    word = make_docx(["Catatan Dina\nBimbingan skripsi dilakukan setiap hari Rabu di ruang dosen."])
    r = client.post("/api/my-documents", headers=s, files={"file": ("catatan.docx", word, DOCX_MIME)})
    assert r.status_code == 201, r.text
    assert r.json()["file_type"] == "docx"
    ans = client.post(f"/api/my-documents/{r.json()['id']}/ask", headers=s,
                      json={"question": "Kapan bimbingan skripsi dilakukan?"}).json()
    assert not ans["refused"] and "Rabu" in ans["answer"], ans


# ---------- Bahasa (Accept-Language) ----------

def test_language_errors_and_refusal(client, admin):
    from app import ratelimit
    ratelimit.reset()
    en = {"Accept-Language": "en"}
    zh = {"Accept-Language": "zh-CN"}
    r = client.post("/api/auth/login", json={"email": "admin@test.id", "password": "salah"}, headers=en)
    assert r.status_code == 401 and r.json()["detail"] == "Incorrect email or password"
    r = client.post("/api/auth/login", json={"email": "admin@test.id", "password": "salah"}, headers=zh)
    assert r.json()["detail"] == "邮箱或密码错误"
    r = client.post("/api/auth/login", json={"email": "admin@test.id", "password": "salah"})
    assert r.json()["detail"] == "Email atau kata sandi salah"           # default tetap Indonesia
    a = client.post("/api/chat/ask", json={"question": "Siapa presiden pertama di planet Mars?"}, headers=en).json()
    assert a["refused"] and a["answer"].startswith("Sorry, Pandu")
    acts = client.get("/api/dashboard/activity", headers={**admin, **en}).json()
    assert not any("ditambahkan ke registri" in e["text"] for e in acts)


def test_language_instruction_in_prompt():
    from app.i18n import answer_language_instruction, current_lang
    tok = current_lang.set("en")
    try:
        assert "English" in answer_language_instruction()
    finally:
        current_lang.reset(tok)
    assert answer_language_instruction() == ""                         # id: tanpa instruksi tambahan


# ---------- Info Kampus (poster & berita) ----------

def _png() -> bytes:
    import struct
    import zlib
    raw = b"\x00\xff\xff\xff"
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def _fake_reader(monkeypatch, data: dict):
    """Ganti pembaca AI dengan hasil tetap (provider fake tidak bisa membaca gambar)."""
    from app.rag import providers
    monkeypatch.setattr(providers.FakeLLM, "read_poster", lambda self, image, mime: dict(data))


def test_info_kampus_poster_flow(client, admin, monkeypatch):
    from datetime import date, timedelta
    from app import ratelimit
    ratelimit.reset()
    day = (date.today() + timedelta(days=5)).isoformat()
    _fake_reader(monkeypatch, {"title": "Seminar Nasional Teknologi Pendidikan", "topic": "seminar", "kind": "seminar",
                               "start_date": day, "start_time": "08.30", "location": "Aula FT UNP", "mode": "hybrid",
                               "registration_url": "https://bit.ly/semnas-unp", "summary_id": "Seminar nasional.",
                               "summary_en": "A national seminar.", "summary_zh": "全国研讨会。", "confidence": 0.9})
    r = client.post("/api/events", headers=admin, files={"file": ("poster.png", _png(), "image/png")},
                    data={"source_url": "https://www.instagram.com/p/abc/"})
    assert r.status_code == 201, r.text
    ev = r.json()
    assert ev["status"] == "draf" and ev["ai_status"] == "selesai" and ev["start_time"] == "08:30"
    assert ev["mode"] == "hybrid" and ev["topic"] == "seminar"
    # draf belum tampil & poster draf butuh token admin
    assert client.get("/api/events/upcoming").json() == []
    assert client.get(f"/api/events/{ev['id']}/poster").status_code == 404
    tok = admin["Authorization"].split()[1]
    assert client.get(f"/api/events/{ev['id']}/poster?token={tok}").status_code == 200
    # duplikat poster ditolak
    assert client.post("/api/events", headers=admin, files={"file": ("p.png", _png(), "image/png")}).status_code == 409
    # terbitkan -> tampil, poster publik
    assert client.post(f"/api/events/{ev['id']}/publish", headers=admin).json()["status"] == "terbit"
    up = client.get("/api/events/upcoming").json()
    assert [e["id"] for e in up] == [ev["id"]]
    assert client.get(f"/api/events/{ev['id']}/poster").status_code == 200
    # chat menjawab dengan kartu poster, sesuai bahasa
    a = client.post("/api/chat/ask", json={"question": "Kapan seminar terdekat?"}).json()
    assert a["events"] and a["events"][0]["title"].startswith("Seminar Nasional") and not a["refused"]
    a_en = client.post("/api/chat/ask", json={"question": "When is the next seminar?"},
                       headers={"Accept-Language": "en"}).json()
    assert a_en["events"][0]["summary"] == "A national seminar." and "WIB" in a_en["events"][0]["when_text"]
    # pertanyaan aturan tidak dibelokkan ke Info Kampus
    rules = client.post("/api/chat/ask", json={"question": "Apa syarat seminar proposal?"}).json()
    # Pertanyaan aturan dijawab dari dokumen resmi lebih dulu. Bila dokumen tidak menjawab, barulah ditawarkan
    # info terkait sebagai pengganti (answer_fallback), dan jawabannya jelas menyebut dokumen resmi tidak menjawab.
    assert "dokumen resmi" in rules["answer"] and "tidak menemukan" in rules["answer"]


def test_info_kampus_text_news_and_results(client, admin):
    from app import ratelimit
    ratelimit.reset()
    text = ("Pengumuman Pemenang Lomba Dies Natalis UNP ke-72\nJuara 1 Lomba Karya Tulis: Tim Rusa Merah (FT)."
            "\nJuara 2: Tim Elang (FMIPA).")
    r = client.post("/api/events", headers=admin, data={"text": text, "topic": "lomba"})
    assert r.status_code == 201, r.text
    ev = r.json()
    assert ev["topic"] == "lomba" and ev["title"].startswith("Pengumuman Pemenang") and ev["ai_status"] == "manual"
    upd = client.patch(f"/api/events/{ev['id']}", headers=admin, json={"kind": "hasil"}).json()
    assert upd["kind"] == "hasil"
    assert client.post(f"/api/events/{ev['id']}/publish", headers=admin).status_code == 200   # tanpa tanggal boleh
    latest = client.get("/api/events/latest?topic=lomba").json()
    assert latest and latest[0]["id"] == ev["id"]
    a = client.post("/api/chat/ask", json={"question": "Siapa pemenang lomba Dies Natalis?"}).json()
    assert a["events"] and a["events"][0]["id"] == ev["id"]
    # topik yang belum ada infonya -> pesan "belum ada", bukan error
    b = client.post("/api/chat/ask", json={"question": "Kapan pembagian lokasi KKN diumumkan?"}).json()
    assert b["events"] == [] and not b["refused"]
    # validasi
    assert client.post("/api/events", headers=admin, data={}).status_code == 422
    assert client.post("/api/events", headers=admin,
                       files={"file": ("x.png", b"bukan gambar", "image/png")}).status_code == 415


def test_info_kampus_expiry_and_admin_filters(client, admin, monkeypatch):
    from datetime import date, timedelta
    _fake_reader(monkeypatch, {"title": "Webinar Lama", "kind": "webinar", "topic": "seminar",
                               "start_date": (date.today() - timedelta(days=3)).isoformat(), "mode": "online"})
    import struct
    png = _png()[:-12] + struct.pack(">I", 0) + b"IEND" + struct.pack(">I", 1)   # isi beda -> bukan duplikat
    ev = client.post("/api/events", headers=admin, files={"file": ("old.png", png, "image/png")}).json()
    client.post(f"/api/events/{ev['id']}/publish", headers=admin)
    assert all(e["id"] != ev["id"] for e in client.get("/api/events/upcoming").json())
    past = client.get("/api/events?when=past", headers=admin).json()
    assert any(e["id"] == ev["id"] and e["is_past"] for e in past)
    # admin memperpanjang masa tayang
    keep = client.patch(f"/api/events/{ev['id']}", headers=admin,
                        json={"expires_date": (date.today() + timedelta(days=2)).isoformat()}).json()
    assert keep["is_past"] is False
    assert client.patch(f"/api/events/{ev['id']}", headers=admin, json={"start_time": "25:99"}).status_code == 422
    assert client.delete(f"/api/events/{ev['id']}", headers=admin).status_code == 204
    assert client.get(f"/api/events/{ev['id']}/poster").status_code == 404


def test_document_topic(client, admin):
    r = client.post("/api/documents", headers=admin, data={"name": "Panduan KKN 2027", "topic": "kkn"},
                    files={"file": ("kkn.pdf", make_pdf(["Pasal 1\nKKN dilaksanakan selama 45 hari."]), "application/pdf")})
    assert r.status_code == 201 and r.json()["topic"] == "kkn"
    d = client.patch(f"/api/documents/{r.json()['id']}", headers=admin, json={"topic": "ngawur"}).json()
    assert d["topic"] == "akademik"


def test_combined_call_one_request(client, monkeypatch):
    """Mode cepat: gerbang grounding + jawaban dalam SATU panggilan model; nomor [n] disamakan dengan kartu sumber."""
    import httpx
    from app import ratelimit
    from app.config import get_settings
    ratelimit.reset()
    calls = []

    def fake_post(url, json=None, **kw):
        calls.append(json["messages"][-1]["content"][:30])
        n = json["messages"][-1]["content"].count("\n[")      # jumlah potongan konteks
        scores = ", ".join(["0.9"] + ["0.1"] * max(0, n - 1))
        out = f"SKOR: {scores}\nJAWABAN: Cuti akademik paling lama empat semester [1]. Lihat juga [2]."
        return httpx.Response(200, json={"choices": [{"message": {"content": out}}]},
                              request=httpx.Request("POST", url))
    monkeypatch.setattr(get_settings(), "llm_provider", "openai")
    monkeypatch.setattr(httpx, "post", fake_post)
    a = client.post("/api/chat/ask", json={"question": "Berapa lama cuti akademik paling lama?"}).json()
    assert not a["refused"], a
    assert len(calls) == 1                                    # satu panggilan, bukan dua
    assert "[1]" in a["answer"] and "[2]" not in a["answer"]  # rujukan ke potongan tak lolos dibuang
    assert len(a["citations"]) == 1
    ratelimit.reset()


def test_answer_cache(client, monkeypatch):
    from app import ratelimit
    from app.config import get_settings
    from app.rag import pipeline
    ratelimit.reset()
    monkeypatch.setattr(get_settings(), "answer_cache_minutes", 30)
    pipeline._CACHE.clear()
    q = {"question": "Berapa lama cuti akademik paling lama?"}
    first = client.post("/api/chat/ask", json=q).json()
    seen = []
    monkeypatch.setattr(pipeline, "_answer", lambda *a, **k: seen.append(1))
    second = client.post("/api/chat/ask", json=q).json()
    assert not seen and second["answer"] == first["answer"]   # dari cache, tanpa memanggil model
    pipeline._CACHE.clear()
    ratelimit.reset()


def test_seed_info_kampus_import(client, tmp_path, monkeypatch):
    """Impor Info Kampus dari folder Instagram: terbit, tampil di 'upcoming', tidak diimpor dua kali."""
    import json
    from datetime import date, timedelta
    from app.config import get_settings
    from app.db import SessionLocal
    from app.services.seed_info import import_seed
    monkeypatch.setattr(get_settings(), "storage_dir", str(tmp_path / "storage"))
    (tmp_path / "posters").mkdir()
    (tmp_path / "posters" / "a.jpg").write_bytes(b"\xff\xd8\xff" + b"0" * 64)
    day = (date.today() + timedelta(days=5)).isoformat()
    (tmp_path / "events.json").write_text(json.dumps({"events": [{
        "key": "akun/1 Nov/1", "posted": date.today().isoformat(), "poster": "posters/a.jpg",
        "title": "Seminar Uji Impor", "topic": "seminar", "kind": "seminar",
        "start_date": day, "start_time": "08:00", "location": "Auditorium UNP", "mode": "offline",
        "summary_id": "Seminar uji.", "content": "Seminar Uji Impor"}]}), encoding="utf-8")
    with SessionLocal() as db:
        assert import_seed(db, tmp_path) == 1
        assert import_seed(db, tmp_path) == 0              # sudah tercatat, tidak dobel
    up = client.get("/api/events/upcoming").json()
    assert any(e["title"] == "Seminar Uji Impor" and e["poster_url"] for e in up)


def test_topik_karier():
    from app.services.events import TOPICS, detect_topics, wants_info
    assert "karier" in TOPICS
    assert "karier" in (detect_topics("Ada lowongan kerja apa?") or ())
    assert wants_info("ada lowongan kerja apa?") and wants_info("kapan campus hiring?")
    assert "karier" not in (detect_topics("kapan kuliah kerja nyata dimulai?") or ())


def test_favorit_kalender_notifikasi(client, admin, monkeypatch):
    """Simpan info, pengingat H-1, langganan topik -> notifikasi, dan berkas .ics."""
    from datetime import date, timedelta
    from app import ratelimit
    ratelimit.reset()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    _fake_reader(monkeypatch, {"title": "Workshop Karier Uji Favorit", "topic": "karier", "kind": "workshop",
                               "start_date": tomorrow, "start_time": "09:00", "location": "Aula Uji",
                               "summary_id": "Workshop karier.", "confidence": 0.9})
    png = _png() + b"fav"                                       # poster berbeda dari tes lain
    ev = client.post("/api/events", headers=admin, files={"file": ("f.png", png, "image/png")}).json()
    client.post(f"/api/events/{ev['id']}/publish", headers=admin)
    h = _student(client, "fav@test.id")
    assert client.get("/api/me/saved", headers=h).json() == []
    assert client.post(f"/api/me/saved/{ev['id']}", headers=h).status_code == 201
    assert client.get("/api/me/saved/ids", headers=h).json() == [ev["id"]]
    n = client.get("/api/me/notifications", headers=h).json()
    assert n["unread"] >= 1 and n["items"][0]["type"] == "reminder" and n["items"][0]["when"] == "tomorrow"
    assert client.post("/api/me/notifications/seen", headers=h).status_code == 204
    assert client.get("/api/me/notifications", headers=h).json()["unread"] == 0
    assert client.put("/api/me/subscriptions", headers=h, json={"topics": ["karier", "ngawur"]}).json()["topics"] == ["karier"]
    ics = client.get(f"/api/events/{ev['id']}/calendar.ics")
    assert ics.status_code == 200 and "BEGIN:VEVENT" in ics.text and "Workshop Karier Uji Favorit" in ics.text
    assert client.delete(f"/api/me/saved/{ev['id']}", headers=h).status_code == 204
    assert client.get("/api/me/saved", headers=h).json() == []
    assert client.get("/api/me/saved").status_code == 401           # wajib login


def test_ig_inbox_import(client, tmp_path, monkeypatch):
    """Folder kotak masuk IG -> draf, lalu dipindah ke _selesai."""
    from app.config import get_settings
    from app.db import SessionLocal
    from app.services.ig_sync import sync_inbox
    monkeypatch.setattr(get_settings(), "storage_dir", str(tmp_path))
    post = tmp_path / "ig_inbox" / "akun_uji" / "akun_uji" / "3 Nov" / "1"
    post.mkdir(parents=True)
    (post / "1.jpg").write_bytes(b"\xff\xd8\xff" + b"inbox" * 20)
    (post / "Capt.txt").write_text("Seminar Uji Kotak Masuk\nTanggal 20 November 2026", encoding="utf-8")
    with SessionLocal() as db:
        res = sync_inbox(db)
    assert res["added"] == 1
    assert (tmp_path / "ig_inbox" / "_selesai").exists() and not (tmp_path / "ig_inbox" / "akun_uji").exists()


def test_topik_beasiswa_hanya_seleksi():
    """Kegiatan organisasi penerima beasiswa (GenBI) = berita; pendaftaran/hasil wawancara tetap beasiswa."""
    from app.models import Event
    from app.services import events as svc
    ev = Event(title="")
    svc.apply_extraction(ev, {"title": "Pelantikan Pengurus GenBI UNP 2026", "topic": "beasiswa", "kind": "berita",
                              "summary_id": "Pengurus GenBI Komisariat UNP resmi dilantik."})
    assert ev.topic == "berita"
    ev2 = Event(title="")
    svc.apply_extraction(ev2, {"title": "Pengumuman Lolos Wawancara Beasiswa Bank Indonesia", "topic": "beasiswa",
                               "kind": "hasil", "summary_id": "Daftar mahasiswa yang lolos tahap wawancara."})
    assert ev2.topic == "beasiswa"


def test_tahap_info_dan_linimasa(client, admin, monkeypatch):
    """Tahap otomatis (beasiswa/lomba), tingkat prestasi, timpa admin, dan jawaban "sudah sampai mana"."""
    from app import ratelimit
    ratelimit.reset()
    posts = [
        ({"title": "Pendaftaran Beasiswa Uji Kencana 2026 Dibuka", "topic": "beasiswa", "kind": "pengumuman",
          "summary_id": "Pendaftaran Beasiswa Uji Kencana dibuka; berkas paling lambat 10 Oktober."}, b"tah1"),
        ({"title": "Jadwal Wawancara Beasiswa Uji Kencana 2026", "topic": "beasiswa", "kind": "wawancara", "start_date": "2030-03-10",
          "summary_id": "Peserta yang lolos berkas mengikuti wawancara."}, b"tah2"),
        ({"title": "Mahasiswa UNP Juara 1 Lomba Uji Nasional 2026", "topic": "lomba", "kind": "hasil",
          "summary_id": "Juara 1 tingkat nasional."}, b"tah3"),
    ]
    ids = []
    for raw, tag in posts:
        _fake_reader(monkeypatch, {**raw, "confidence": 0.9})
        ev = client.post("/api/events", headers=admin, files={"file": ("t.png", _png() + tag, "image/png")}).json()
        client.post(f"/api/events/{ev['id']}/publish", headers=admin)
        ids.append(ev["id"])
    got = {e["id"]: e for e in client.get("/api/events/latest?limit=100").json()}
    assert got[ids[0]]["stage"] == "daftar" and got[ids[1]]["stage"] == "wawancara"
    assert got[ids[2]]["stage"] == "hasil" and got[ids[2]]["level"] == "nasional"
    # admin menimpa tahap + memberi nama program yang sama -> satu linimasa
    for i in ids[:2]:
        r = client.patch(f"/api/events/{i}", headers=admin, json={"program": "Beasiswa Uji Kencana 2026"})
        assert r.status_code == 200 and r.json()["program"] == "Beasiswa Uji Kencana 2026"
    assert client.patch(f"/api/events/{ids[0]}", headers=admin, json={"stage": "pemenang"}).status_code == 422
    r = client.patch(f"/api/events/{ids[0]}", headers=admin, json={"stage": "seleksi"}).json()
    assert r["stage"] == "seleksi" and r["stage_admin"] == "seleksi"
    r = client.patch(f"/api/events/{ids[0]}", headers=admin, json={"stage": ""}).json()
    assert r["stage"] == "daftar" and r["stage_admin"] is None


def test_tahap_otomatis_unit():
    from types import SimpleNamespace as N
    from app.services import stages as stg

    def ev(**k):
        base = dict(title="", summary="", content="", topic="beasiswa", kind="pengumuman", registration_url=None,
                    stage=None, level=None, program=None, start_at=None, published_at=None, created_at=None)
        return N(**{**base, **k})
    # poster pembukaan yang menuliskan seluruh jadwal tetap "daftar"
    assert stg.stage_of(ev(title="Beasiswa Cendekia BAZNAS 2026", summary="Pendaftaran 9–27 Sep, wawancara 15 Okt.")) == "daftar"
    assert stg.stage_of(ev(title="Hasil Seleksi Beasiswa ADik Diumumkan", kind="hasil")) == "hasil"
    assert stg.stage_of(ev(title="Live Q&A Beasiswa", kind="seminar")) == "info"
    assert stg.stage_of(ev(title="Technical Meeting Lomba X", topic="lomba", kind="lomba")) == "pelaksanaan"
    assert stg.stage_of(ev(title="Jadwal Wisuda Periode 145", topic="akademik")) == "wisuda"
    assert stg.level_of(ev(title="Raih Emas Karate Porprov", topic="lomba", kind="hasil")) == "provinsi"
    assert stg.program_of(ev(title="Pendaftaran Bantuan Pendidikan Kebanksentralan Dibuka")) == "Beasiswa Bank Indonesia"


def test_poster_thumbnail_dan_info_publik(client, admin, monkeypatch):
    """Kartu memakai thumbnail WebP kecil; info terbit bisa dibuka lewat /api/events/{id} (tautan dibagikan)."""
    import io
    import pytest
    PIL = pytest.importorskip("PIL.Image")
    from app import ratelimit
    ratelimit.reset()
    buf = io.BytesIO()
    PIL.new("RGB", (1080, 1350), (200, 30, 30)).save(buf, "JPEG")
    _fake_reader(monkeypatch, {"title": "Uji Thumbnail Poster", "topic": "seminar", "kind": "seminar", "start_date": "2030-03-10", "confidence": 0.9})
    ev = client.post("/api/events", headers=admin, files={"file": ("p.jpg", buf.getvalue(), "image/jpeg")}).json()
    assert client.get(f"/api/events/{ev['id']}").status_code == 404           # masih draf
    client.post(f"/api/events/{ev['id']}/publish", headers=admin)
    got = client.get(f"/api/events/{ev['id']}").json()
    assert got["poster_thumb_url"].endswith("size=thumb")
    r = client.get(got["poster_thumb_url"])
    assert r.status_code == 200 and r.headers["content-type"] == "image/webp"
    assert len(r.content) < len(buf.getvalue())
    with PIL.open(io.BytesIO(r.content)) as im:
        assert im.width == 600


def test_assetlinks_android(client, monkeypatch):
    from app.config import get_settings
    assert client.get("/.well-known/assetlinks.json").json() == []
    monkeypatch.setattr(get_settings(), "android_sha256", "aa:bb")
    got = client.get("/.well-known/assetlinks.json").json()
    assert got[0]["target"]["package_name"] == "id.ac.unp.pandu" and got[0]["target"]["sha256_cert_fingerprints"] == ["AA:BB"]


def test_hubungi_admin_laporan(client, admin):
    """Laporan kendala: tamu wajib kontak, mahasiswa melihat balasan admin di Bantuan & lonceng."""
    from app import ratelimit
    ratelimit.reset()
    assert client.post("/api/support", json={"category": "error", "message": "Halaman tidak bisa dibuka sama sekali"}).status_code == 422
    r = client.post("/api/support", json={"category": "error", "message": "Halaman tidak bisa dibuka sama sekali",
                                          "contact": "tamu@test.id"})
    assert r.status_code == 201 and r.json()["status"] == "baru"
    h = _student(client, "lapor@test.id")
    t = client.post("/api/support", headers=h, json={"category": "jawaban", "message": "Jawaban tentang KRS keliru tanggalnya",
                                                     "context": {"page": "/assistant", "question": "kapan KRS?", "log_id": 3,
                                                                 "evil": "<script>"}}).json()
    assert t["context"] == {"page": "/assistant", "question": "kapan KRS?", "log_id": 3}
    assert client.get("/api/support", headers=h).status_code == 403                 # daftar semua = admin saja
    assert client.get("/api/support?status=baru", headers=admin).json()[0]["id"] == t["id"]
    r = client.patch(f"/api/support/{t['id']}", headers=admin, json={"reply": "Terima kasih, sudah kami perbaiki."}).json()
    assert r["status"] == "diproses" and r["replied_at"]
    mine = client.get("/api/support/mine", headers=h).json()
    assert mine[0]["reply"].startswith("Terima kasih")
    n = client.get("/api/me/notifications", headers=h).json()
    assert any(it["type"] == "support" and it["ticket"]["id"] == t["id"] for it in n["items"])
    assert client.patch(f"/api/support/{t['id']}", headers=admin, json={"status": "ngawur"}).status_code == 422
    assert client.get("/api/support/stats", headers=admin).json()["diproses"] >= 1


def test_kontak_whatsapp_admin(client):
    from app.api.support import wa_number
    assert wa_number("0812-0000-000") == "628120000000" and wa_number("+62 812 0000 000") == "628120000000"
    assert client.get("/api/support/contact").json()["whatsapp"] is None
