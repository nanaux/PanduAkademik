"""Penyedia embedding & LLM. 'fake' = offline deterministik; 'openai' = API kompatibel OpenAI."""
import hashlib
import json
import math

import httpx

from app.config import get_settings
from app.rag.text import tokenize


class FakeEmbedder:
    def __init__(self, dim: int):
        self.dim = dim

    def embed(self, texts: list[str]) -> list[list[float]]:
        out = []
        for t in texts:
            v = [0.0] * self.dim
            toks = tokenize(t)
            grams = toks + [a + "_" + b for a, b in zip(toks, toks[1:])]
            for g in grams:
                h = int(hashlib.md5(g.encode()).hexdigest(), 16)
                v[h % self.dim] += 1.0 if (h >> 8) % 2 else -1.0
            n = math.sqrt(sum(x * x for x in v)) or 1.0
            out.append([x / n for x in v])
        return out


class OpenAICompatEmbedder:
    def __init__(self, s):
        self.s = s

    _cache: dict = {}                            # vektor pertanyaan yang sama tidak diminta ulang

    def embed(self, texts: list[str]) -> list[list[float]]:
        if len(texts) == 1:
            key = (self.s.embedding_model, texts[0].strip().lower())
            if key in self._cache:
                return [self._cache[key]]
            vec = self._embed(texts)[0]
            if len(self._cache) > 500:
                self._cache.clear()
            self._cache[key] = vec
            return [vec]
        return self._embed(texts)

    def _embed(self, texts: list[str]) -> list[list[float]]:
        res = []
        for i in range(0, len(texts), 64):
            r = _post_with_retry(self.s, "/embeddings",
                                 {"model": self.s.embedding_model, "input": texts[i:i + 64]}, timeout=60)
            res += [d["embedding"] for d in sorted(r.json()["data"], key=lambda d: d["index"])]
        return res


class FakeLLM:
    """Ekstraktif: ambil kalimat dari konteks dengan tumpang-tindih kata terbanyak.
    HANYA untuk uji alur offline - tidak menyusun jawaban sungguhan."""
    def answer(self, question: str, contexts: list[dict], private: bool = False) -> str:
        q = set(tokenize(question))
        best, score = None, -1
        for i, c in enumerate(contexts, 1):
            for sent in c["text"].replace("\n", " ").split(". "):
                s = len(q & set(tokenize(sent)))
                if s > score:
                    best, score = (sent.strip().rstrip(".") + f". [{i}]"), s
        return best or ""

    def judge_grounding(self, question: str, context: str) -> float:
        q = set(tokenize(question))
        hit = len(q & set(tokenize(context)))
        if not q or (len(q) > 1 and hit < 2):   # minimal 2 kata kunci cocok
            return 0.0
        return hit / len(q)

    def judge_grounding_batch(self, question: str, contexts: list[str]) -> list[float]:
        return [self.judge_grounding(question, c) for c in contexts]

    def answer_and_judge(self, question: str, contexts: list[dict], threshold: float,
                         private: bool = False) -> tuple[list[float] | None, str]:
        """Versi offline dari panggilan gabungan: nilai dulu, lalu jawab hanya dari potongan yang lolos.
        Nomor [n] tetap mengacu ke urutan potongan semula."""
        scores = self.judge_grounding_batch(question, [c["text"] for c in contexts])
        q = set(tokenize(question))
        best, score = None, -1
        for i, (c, g) in enumerate(zip(contexts, scores), 1):
            if g < threshold:
                continue
            for sent in c["text"].replace("\n", " ").split(". "):
                s = len(q & set(tokenize(sent)))
                if s > score:
                    best, score = (sent.strip().rstrip(".") + f". [{i}]"), s
        return scores, best or ""

    def read_text(self, text: str) -> dict:
        """Tanpa model AI: judul = baris pertama, ringkasan = awal teks. Admin melengkapi sisanya."""
        lines = [x.strip() for x in text.splitlines() if x.strip()]
        body = " ".join(lines[1:]) or (lines[0] if lines else "")
        return {"title": lines[0][:300] if lines else "", "kind": "berita", "topic": "berita", "content": text,
                "summary_id": body[:280], "_note": "Model AI belum dipasang (LLM_PROVIDER=fake). Periksa topik, tanggal, dan ringkasan."}

    def read_poster(self, image: bytes, mime: str) -> dict:
        """Tanpa model AI sungguhan poster tidak bisa dibaca: admin mengisi sendiri."""
        return {"_note": "Model AI belum dipasang (LLM_PROVIDER=fake). Isi detail acara secara manual."}


_BULAN = ("Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
          "Agustus", "September", "Oktober", "November", "Desember")


def _today_id() -> str:
    from datetime import date
    d = date.today()
    return f"{d.day} {_BULAN[d.month - 1]} {d.year}"


SYSTEM_PROMPT = """Kamu adalah Pandu, pemandu kampus Universitas Negeri Padang (UNP).
Tanggal hari ini: {today}.
Aturan WAJIB:
1. Jawab HANYA berdasarkan potongan dokumen di bagian KONTEKS. Jangan memakai pengetahuan luar.
2. Setiap klaim diberi penanda sumber [n] sesuai nomor potongan.
3. Jika konteks tidak memuat jawabannya, balas persis: TIDAK_DITEMUKAN
4. Ikuti bentuk yang diminta penanya: daftar, langkah-langkah, perbandingan, ringkasan, atau jawaban singkat.
   Bila tidak diminta bentuk tertentu, jawab langsung dan ringkas, lalu tambahkan rincian yang relevan.
5. Tanggal, angka, syarat, dan nama menu ditulis persis seperti di dokumen.
6. Bila dokumen mengatur periode tertentu (mis. semester atau periode wisuda), sebutkan periodenya, dan
   kaitkan dengan tanggal hari ini bila penanya bertanya "kapan", "berikutnya", atau "sekarang".
7. Bahasa Indonesia baku yang mudah dipahami mahasiswa.
8. Jangan memakai tanda pisah panjang (—); pakai koma, titik dua, atau kalimat baru."""

PRIVATE_SYSTEM_PROMPT = """Kamu adalah Pandu, asisten yang membantu mahasiswa memahami dokumen PDF yang
DIUNGGAH SENDIRI oleh mahasiswa tersebut. Dokumen ini BUKAN dokumen resmi yang diverifikasi kampus.
Tanggal hari ini: {today}.
Aturan WAJIB:
1. Jawab HANYA berdasarkan potongan dokumen di bagian KONTEKS. Jangan memakai pengetahuan luar.
2. Setiap klaim diberi penanda sumber [n] sesuai nomor potongan.
3. Jika konteks tidak memuat jawabannya, balas persis: TIDAK_DITEMUKAN
4. Lakukan apa yang diminta penanya terhadap isi dokumen: menjawab, meringkas, membuat daftar poin,
   menjelaskan istilah, membandingkan bagian, atau menyusun langkah, tetap hanya dari isi konteks.
5. Tanggal, angka, dan nama ditulis persis seperti di dokumen.
6. Bahasa Indonesia yang mudah dipahami.
7. Jangan memakai tanda pisah panjang (—); pakai koma, titik dua, atau kalimat baru."""


class OpenAICompatLLM:
    def __init__(self, s):
        self.s = s

    def _chat(self, messages, max_tokens=400) -> str:
        r = _post_with_retry(self.s, "/chat/completions",
                             {"model": self.s.llm_model, "messages": messages,
                              "temperature": 0, "max_tokens": max_tokens},
                             timeout=self.s.llm_timeout_seconds)
        return r.json()["choices"][0]["message"]["content"].strip()

    def answer(self, question: str, contexts: list[dict], private: bool = False) -> str:
        ctx = "\n\n".join(f"[{i}] ({c['document_name']}, {c['section'] or '-'}, hlm. {c['page']})\n{c['text']}"
                          for i, c in enumerate(contexts, 1))
        from app.i18n import answer_language_instruction
        system = (PRIVATE_SYSTEM_PROMPT if private else SYSTEM_PROMPT).format(today=_today_id())
        if lang_rule := answer_language_instruction():       # pengguna memilih English / 中文
            system += "\n\nBAHASA JAWABAN: " + lang_rule
        out = self._chat([{"role": "system", "content": system},
                          {"role": "user", "content": f"KONTEKS:\n{ctx}\n\nPERTANYAAN: {question}"}],
                         max_tokens=1200)
        return "" if "TIDAK_DITEMUKAN" in out else out

    def judge_grounding(self, question: str, context: str) -> float:
        return self.judge_grounding_batch(question, [context])[0]

    def answer_and_judge(self, question: str, contexts: list[dict], threshold: float,
                         private: bool = False) -> tuple[list[float] | None, str]:
        """SATU panggilan model untuk dua pekerjaan: menilai tiap potongan (gerbang grounding) dan
        menjawab. Separuh lebih cepat daripada dua panggilan berurutan. Skor None = format balasan
        tidak terbaca -> pipeline memakai jalur dua panggilan (aman)."""
        ctx = "\n\n".join(f"[{i}] ({c['document_name']}, {c['section'] or '-'}, hlm. {c['page']})\n{c['text']}"
                          for i, c in enumerate(contexts, 1))
        from app.i18n import answer_language_instruction
        system = (PRIVATE_SYSTEM_PROMPT if private else SYSTEM_PROMPT).format(today=_today_id())
        if lang_rule := answer_language_instruction():
            system += "\n\nBAHASA JAWABAN: " + lang_rule
        system += (f"\n\nFORMAT BALASAN (wajib):\nBaris 1: SKOR: {len(contexts)} angka 0-1 dipisah koma, satu per "
                   "potongan sesuai urutan, = seberapa cukup potongan itu memuat jawaban pertanyaan.\n"
                   f"Baris 2 dst.: JAWABAN: jawabanmu, hanya dari potongan berskor >= {threshold}, "
                   "atau TIDAK_DITEMUKAN bila tidak ada.")
        out = self._chat([{"role": "system", "content": system},
                          {"role": "user", "content": f"KONTEKS:\n{ctx}\n\nPERTANYAAN: {question}"}],
                         max_tokens=1200)
        return _parse_combined(out, len(contexts))

    def judge_grounding_batch(self, question: str, contexts: list[str]) -> list[float]:
        """Nilai semua potongan dalam SATU panggilan (dulu satu panggilan per potongan).
        Penting untuk API gratis yang membatasi jumlah permintaan per menit."""
        blocks = "\n\n".join(f"[{i}]\n{c}" for i, c in enumerate(contexts, 1))
        prompt = ("Untuk setiap KONTEKS bernomor, nilai apakah ia memuat informasi yang cukup untuk menjawab "
                  f"PERTANYAAN. Balas JSON saja: {{\"scores\": [{len(contexts)} angka 0-1 sesuai urutan]}}.\n\n"
                  f"PERTANYAAN: {question}\n\nKONTEKS:\n{blocks}")
        raw = self._chat([{"role": "user", "content": prompt}], max_tokens=max(256, 20 + 8 * len(contexts)))
        try:
            data = json.loads(raw[raw.find("{"): raw.rfind("}") + 1])
            if "scores" in data:
                scores = [float(x) for x in data["scores"]]
            else:                                   # model menjawab satu skor untuk semua
                scores = [float(data["score"])] * len(contexts)
        except (ValueError, KeyError, TypeError):
            return [0.0] * len(contexts)          # tak terbaca -> anggap tidak berdasar bukti (aman: menolak)
        return (scores + [0.0] * len(contexts))[:len(contexts)]

    def read_text(self, text: str) -> dict:
        """Baca teks berita/pengumuman yang ditempel admin -> dict mentah sesuai POSTER_PROMPT."""
        prompt = POSTER_PROMPT.format(today=_today_id(), source="teks berita/pengumuman")
        raw = self._chat([{"role": "user", "content": f"{prompt}\n\nTEKS:\n{text[:12000]}"}], max_tokens=1500)
        return json.loads(raw[raw.find("{"): raw.rfind("}") + 1])

    def read_poster(self, image: bytes, mime: str) -> dict:
        """Baca poster acara (gambar) -> dict mentah sesuai POSTER_PROMPT. Lempar exception bila gagal."""
        import base64
        url = f"data:{mime};base64,{base64.b64encode(image).decode()}"
        prompt = POSTER_PROMPT.format(today=_today_id(), source="poster/flyer")
        r = _post_with_retry(self.s, "/chat/completions", {
            "model": self.s.vision_model or self.s.llm_model, "temperature": 0, "max_tokens": 1500,
            "messages": [{"role": "user", "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": url}}]}],
        }, timeout=max(self.s.llm_timeout_seconds, 45))
        raw = r.json()["choices"][0]["message"]["content"]
        return json.loads(raw[raw.find("{"): raw.rfind("}") + 1])


POSTER_PROMPT = """Kamu membaca {source} kampus Universitas Negeri Padang (mis. unggahan Instagram UNP, situs berita,
atau pengumuman resmi). Hari ini {today} (zona waktu WIB). Baca SEMUA teks dengan cermat, termasuk tulisan kecil,
daftar nama, dan tabel, lalu balas HANYA JSON (tanpa penjelasan) dengan kunci berikut. Isi null bila tidak tercantum -
JANGAN mengarang.
{{
  "title": "judul persis seperti di sumber",
  "topic": "akademik | maba | kkn | beasiswa | lomba | seminar | karier | berita",
  "kind": "seminar | webinar | workshop | kuliah_umum | pelatihan | lomba | wawancara | hasil | pengumuman | berita | lainnya",
  "start_date": "YYYY-MM-DD tanggal acara/batas waktu utama, atau null",  "start_time": "HH:MM (24 jam, WIB) atau null",
  "end_date": "YYYY-MM-DD atau null", "end_time": "HH:MM atau null",
  "location": "tempat/ruang/gedung, atau platform (Zoom, YouTube, Google Meet), atau null",
  "mode": "online | offline | hybrid",
  "organizer": "penyelenggara / mitra (mis. nama yayasan beasiswa)",
  "speakers": ["nama narasumber"],
  "registration_url": "tautan pendaftaran persis (http...) atau null",
  "fee": "Gratis / Rp ... / null",
  "contact": "narahubung atau null",
  "content": "SALIN seluruh teks penting apa adanya: syarat, jadwal per tahap, daftar pemenang/penerima/peserta lolos, lokasi KKN, dsb.",
  "summary_id": "1-2 kalimat Bahasa Indonesia: info apa, untuk siapa, kapan",
  "summary_en": "the same summary in English",
  "summary_zh": "同样的简介，简体中文",
  "confidence": 0.0
}}
Panduan topik: beasiswa (HANYA pendaftaran/seleksi, jadwal & hasil wawancara, pengumuman penerima/lolos beasiswa; kegiatan organisasi penerima beasiswa seperti GenBI - pelantikan, edukasi, kilas balik - masuk berita); lomba (lomba, Dies Natalis UNP,
pemenang/juara); kkn (pembagian lokasi, pembekalan, jadwal KKN); maba (PMB, PKKMB, daftar ulang mahasiswa baru);
seminar (seminar, webinar, workshop, kuliah umum, pelatihan); akademik (KRS, kuliah, yudisium, wisuda); selain itu berita.
kind "hasil" = pengumuman pemenang, penerima, atau peserta yang lolos. kind "wawancara" = jadwal wawancara/seleksi.
Tahun yang tidak tertulis = kejadian terdekat setelah hari ini. "Pukul 08.00 WIB" -> "08:00".
Zoom/YouTube/Meet/daring -> online; ruang/gedung/aula/luring -> offline; keduanya -> hybrid; bukan acara -> offline."""


# Model Gemini "berpikir" dulu sebelum menjawab (thinking) -> tiap panggilan bisa 5-15 detik.
# Untuk Pandu tidak perlu: matikan/kecilkan. Nilai yang diterima beda per model, jadi dicoba
# berurutan sekali, lalu yang berhasil diingat. LLM_REASONING_EFFORT di .env bisa memaksa nilainya
# ("off" = jangan dikirim sama sekali).
_EFFORT_CHAIN = ["none", "minimal", "low", None]
_effort_ok: dict[str, str | None] = {}


def _effort_candidates(s, path: str):
    forced = (getattr(s, "llm_reasoning_effort", "") or "").strip().lower()
    if path != "/chat/completions":
        return [None]
    if forced:
        return [None] if forced == "off" else [forced, None]
    if "generativelanguage.googleapis.com" not in s.openai_base_url:
        return [None]                            # OpenAI/Ollama: biarkan apa adanya
    return _EFFORT_CHAIN


def _parse_combined(out: str, n: int) -> tuple[list[float] | None, str]:
    import re
    m = re.search(r"SKOR[*_\s]*:[*_\s]*([0-9.,\s]+)", out, re.I)
    a = re.search(r"JAWABAN[*_\s]*:[*_\s]*(.*)", out, re.I | re.S)
    if not m or not a:
        return None, ""
    try:
        scores = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", m.group(1))][:n]
    except ValueError:
        return None, ""
    if not scores:
        return None, ""
    answer = a.group(1).strip()
    return (scores + [0.0] * n)[:n], ("" if "TIDAK_DITEMUKAN" in answer else answer)


def _post_with_retry(s, path: str, payload: dict, timeout: float):
    """POST ke API kompatibel OpenAI. Saat kena batas laju (429) - sering terjadi di jalur
    gratis - tunggu sebentar lalu coba sekali lagi sebelum menyerah."""
    model = payload.get("model", "")
    if model in _effort_ok:
        cands = [_effort_ok[model]]
    else:
        cands = _effort_candidates(s, path)
    last = None
    for eff in cands:
        body = dict(payload, reasoning_effort=eff) if eff else payload
        r = _post_once(s, path, body, timeout)
        if r.status_code == 400 and eff and len(cands) > 1:
            last = r
            continue                             # model ini tidak menerima nilai itu -> coba berikutnya
        if r.is_success:
            _effort_ok[model] = eff
        r.raise_for_status()
        return r
    last.raise_for_status()
    return last


def _post_once(s, path: str, payload: dict, timeout: float):
    import time
    url = s.openai_base_url.rstrip("/") + path
    headers = {"Authorization": f"Bearer {s.openai_api_key}"}
    r = httpx.post(url, headers=headers, json=payload, timeout=timeout)
    if r.status_code in (401, 403) and "googleapis.com" in url:
        # Kunci Gemini format baru ("AQ.") kadang ditolak sebagai Bearer -> kirim lewat header kunci Google.
        headers = {"x-goog-api-key": s.openai_api_key}
        r = httpx.post(url, headers=headers, json=payload, timeout=timeout)
    if r.status_code == 429:
        try:
            wait = float(r.headers.get("retry-after", "3"))
        except ValueError:
            wait = 3.0
        time.sleep(min(max(wait, 1.0), 8.0))
        r = httpx.post(url, headers=headers, json=payload, timeout=timeout)
    return r


def get_embedder():
    s = get_settings()
    return OpenAICompatEmbedder(s) if s.embedding_provider == "openai" else FakeEmbedder(s.embedding_dim)


def get_llm():
    s = get_settings()
    return OpenAICompatLLM(s) if s.llm_provider == "openai" else FakeLLM()
