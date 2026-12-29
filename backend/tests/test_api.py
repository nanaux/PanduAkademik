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
    assert client.get(f"/api/documents/{v1['id']}", headers=admin).json()["status"] == "Dicabut"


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
