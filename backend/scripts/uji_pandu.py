"""Uji Pandu sekali jalan: (1) tes otomatis pytest, (2) 40 pertanyaan uji -> ketepatan + waktu respons.

Pakai (di folder Pandu-Backend):
    .venv\\Scripts\\python.exe -m scripts.uji_pandu              (semua)
    .venv\\Scripts\\python.exe -m scripts.uji_pandu --tanpa-pytest
    .venv\\Scripts\\python.exe -m scripts.uji_pandu --mode strict   (bandingkan dengan RAG_MODE=strict)

Hasil: laporan-uji-<tanggal>.md (+ .csv) di folder Pandu-Backend. Pertanyaan diambil dari
seed/eval/pertanyaan_uji.csv (boleh ditambah sendiri). Memakai model AI sesuai .env, jadi angka waktu
mencerminkan pemakaian sungguhan. Pertanyaan uji TIDAK dicatat ke log pertanyaan/dasbor.

Jenis pertanyaan:
  dokumen = harus dijawab dari dokumen resmi dan memuat salah satu kata di kolom harus_memuat (dipisah |)
  info    = harus dijawab dengan kartu Info Kampus; judul/ringkasan kartu memuat kata harapan (bila diisi)
  tolak   = di luar cakupan: Pandu harus menolak menjawab (tidak mengarang)
"""
import csv
import os
import statistics
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
QUESTIONS = ROOT / "seed" / "eval" / "pertanyaan_uji.csv"


def run_pytest() -> tuple[str, bool]:
    print("[1/2] Menjalankan tes otomatis (pytest)... bisa 1-3 menit")
    try:
        p = subprocess.run([sys.executable, "-m", "pytest", "-q", "--no-header", "-p", "no:cacheprovider"],
                           cwd=ROOT, capture_output=True, text=True, timeout=900)
    except FileNotFoundError:
        return "pytest tidak ditemukan (jalankan: pip install -r requirements.txt)", False
    except subprocess.TimeoutExpired:
        return "pytest melebihi 15 menit, dihentikan", False
    out = (p.stdout + p.stderr).strip().splitlines()
    summary = next((l for l in reversed(out) if " passed" in l or " failed" in l or " error" in l), out[-1] if out else "")
    ok = p.returncode == 0
    detail = "\n".join(l for l in out if l.startswith(("FAILED", "ERROR")))[:4000]
    return summary + (("\n\n```\n" + detail + "\n```") if detail else ""), ok


def ask(db, q: str):
    """Sama dengan alur /api/chat/ask, tanpa mencatat ke log pertanyaan."""
    from app.rag.pipeline import answer_question
    from app.services.events import answer_fallback, answer_info
    t0 = time.perf_counter()
    info = answer_info(db, q, "id")
    if info and info[1]:
        return {"route": "info", "text": info[0], "events": info[1], "refused": False,
                "ms": (time.perf_counter() - t0) * 1000}
    r = answer_question(db, q, use_cache=False)
    if r.refused:
        if info:
            return {"route": "info_kosong", "text": info[0], "events": [], "refused": False,
                    "ms": (time.perf_counter() - t0) * 1000}
        fb = answer_fallback(db, q, "id")
        if fb:
            return {"route": "info", "text": fb[0], "events": fb[1], "refused": False,
                    "ms": (time.perf_counter() - t0) * 1000}
    return {"route": "dokumen", "text": r.answer, "events": [], "refused": r.refused,
            "reason": r.refusal_reason, "ms": (time.perf_counter() - t0) * 1000}


def judge(row: dict, res: dict) -> bool:
    words = [w.strip() for w in (row.get("harus_memuat") or "").split("|") if w.strip()]
    kind = row["jenis"].strip()
    if kind == "tolak":
        return res["refused"]
    if kind == "info":
        if not res["events"]:
            return False
        blob = " ".join(f"{e.title} {e.summary or ''}" for e in res["events"])
        return not words or any(w.lower() in blob.lower() for w in words)
    # dokumen
    if res["refused"] or res["route"] != "dokumen":
        return False
    return not words or any(w.lower() in res["text"].lower() for w in words)


def main():
    args = sys.argv[1:]
    if "--mode" in args:
        os.environ["RAG_MODE"] = args[args.index("--mode") + 1]
    os.environ.setdefault("ANSWER_CACHE_MINUTES", "0")
    os.chdir(ROOT)
    pytest_summary, pytest_ok = ("dilewati (--tanpa-pytest)", True) if "--tanpa-pytest" in args else run_pytest()
    print("      ", pytest_summary.splitlines()[0] if pytest_summary else "")

    from app.config import get_settings
    from app.db import SessionLocal
    from app.main import init_db
    init_db()
    s = get_settings()
    rows = list(csv.DictReader(open(QUESTIONS, encoding="utf-8")))
    print(f"[2/2] Menguji {len(rows)} pertanyaan (model: {s.llm_provider}/{s.llm_model}, mode: {s.rag_mode})...")
    results = []
    with SessionLocal() as db:
        for i, row in enumerate(rows, 1):
            try:
                res = ask(db, row["pertanyaan"])
                ok = judge(row, res)
            except Exception as e:  # noqa: BLE001
                res, ok = {"route": "error", "text": str(e), "events": [], "refused": False, "ms": 0}, False
            results.append((row, res, ok))
            print(f"  {i:>2}. [{'OK ' if ok else 'X  '}] {res['ms']:6.0f} ms  {row['pertanyaan'][:60]}")

    # ---- ringkasan ----
    by = {}
    for row, res, ok in results:
        by.setdefault(row["jenis"], []).append(ok)
    ms = [res["ms"] for _, res, _ in results if res["ms"] > 0]
    total_ok = sum(ok for _, _, ok in results)
    p95 = sorted(ms)[max(0, int(len(ms) * 0.95) - 1)] if ms else 0
    stamp = datetime.now().strftime("%Y-%m-%d_%H%M")
    lines = [f"# Laporan Uji Pandu - {datetime.now():%d %B %Y %H:%M}", "",
             f"- Model: `{s.llm_provider}` / `{s.llm_model}` · embedding `{s.embedding_provider}` / `{s.embedding_model}`",
             f"- Mode RAG: `{s.rag_mode}` · ambang kemiripan {s.similarity_threshold} · ambang grounding {s.grounding_threshold}",
             "", "## 1. Tes otomatis (pytest)", "", ("✅ " if pytest_ok else "❌ ") + pytest_summary, "",
             "## 2. Ketepatan jawaban", "",
             f"**Total: {total_ok}/{len(results)} benar ({100 * total_ok / max(1, len(results)):.0f}%)**", "",
             "| Jenis | Benar | Persen |", "|---|---|---|"]
    for k in ("info", "dokumen", "tolak"):
        if k in by:
            lines.append(f"| {k} | {sum(by[k])}/{len(by[k])} | {100 * sum(by[k]) / len(by[k]):.0f}% |")
    lines += ["", "## 3. Waktu respons", "",
              f"- Rata-rata: **{statistics.mean(ms) / 1000:.2f} detik**" if ms else "- (tidak ada data)",
              f"- Median: {statistics.median(ms) / 1000:.2f} detik" if ms else "",
              f"- P95: {p95 / 1000:.2f} detik · tercepat {min(ms) / 1000:.2f} · terlama {max(ms) / 1000:.2f}" if ms else "",
              "", "## 4. Rincian", "", "| # | Pertanyaan | Jenis | Hasil | Jalur | Waktu (dtk) | Keterangan |",
              "|---|---|---|---|---|---|---|"]
    for i, (row, res, ok) in enumerate(results, 1):
        note = ", ".join(e.title[:40] for e in res["events"][:2]) if res["events"] else (
            ("ditolak: " + str(res.get("reason"))) if res["refused"] else res["text"][:70].replace("\n", " "))
        lines.append(f"| {i} | {row['pertanyaan']} | {row['jenis']} | {'✅' if ok else '❌'} | {res['route']} | "
                     f"{res['ms'] / 1000:.2f} | {note.replace('|', '/')} |")
    lines += ["", "_Info Kampus punya masa tayang: pertanyaan tentang acara yang sudah lewat wajar gagal. "
              "Perbarui pertanyaan_uji.csv sesuai info yang sedang tayang._"]
    md = ROOT / f"laporan-uji-{stamp}.md"
    md.write_text("\n".join(l for l in lines if l is not None), encoding="utf-8")
    with open(ROOT / f"laporan-uji-{stamp}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["pertanyaan", "jenis", "benar", "jalur", "waktu_ms", "ditolak"])
        for row, res, ok in results:
            w.writerow([row["pertanyaan"], row["jenis"], int(ok), res["route"], round(res["ms"]), int(res["refused"])])
    print(f"\nSelesai: {total_ok}/{len(results)} benar · rata-rata "
          f"{(statistics.mean(ms) / 1000 if ms else 0):.2f} dtk · pytest {'LULUS' if pytest_ok else 'ADA YANG GAGAL'}")
    print(f"Laporan: {md}")


if __name__ == "__main__":
    main()
