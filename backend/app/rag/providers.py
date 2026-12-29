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

    def embed(self, texts: list[str]) -> list[list[float]]:
        res = []
        for i in range(0, len(texts), 64):
            r = httpx.post(f"{self.s.openai_base_url}/embeddings",
                           headers={"Authorization": f"Bearer {self.s.openai_api_key}"},
                           json={"model": self.s.embedding_model, "input": texts[i:i + 64]},
                           timeout=60)
            r.raise_for_status()
            res += [d["embedding"] for d in sorted(r.json()["data"], key=lambda d: d["index"])]
        return res


class FakeLLM:
    """Ekstraktif: ambil kalimat dari konteks dengan tumpang-tindih kata terbanyak."""
    def answer(self, question: str, contexts: list[dict]) -> str:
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


SYSTEM_PROMPT = """Kamu adalah JANGKAR, asisten layanan akademik Fakultas Teknik UNP.
Aturan WAJIB:
1. Jawab HANYA berdasarkan potongan dokumen di bagian KONTEKS. Jangan memakai pengetahuan luar.
2. Setiap klaim diberi penanda sumber [n] sesuai nomor potongan.
3. Jika konteks tidak memuat jawabannya, balas persis: TIDAK_DITEMUKAN
4. Bahasa Indonesia baku, ringkas, maksimal 5 kalimat."""


class OpenAICompatLLM:
    def __init__(self, s):
        self.s = s

    def _chat(self, messages, max_tokens=400) -> str:
        r = httpx.post(f"{self.s.openai_base_url}/chat/completions",
                       headers={"Authorization": f"Bearer {self.s.openai_api_key}"},
                       json={"model": self.s.llm_model, "messages": messages,
                             "temperature": 0, "max_tokens": max_tokens},
                       timeout=self.s.llm_timeout_seconds)
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"].strip()

    def answer(self, question: str, contexts: list[dict]) -> str:
        ctx = "\n\n".join(f"[{i}] ({c['document_name']}, {c['section'] or '-'}, hlm. {c['page']})\n{c['text']}"
                          for i, c in enumerate(contexts, 1))
        out = self._chat([{"role": "system", "content": SYSTEM_PROMPT},
                          {"role": "user", "content": f"KONTEKS:\n{ctx}\n\nPERTANYAAN: {question}"}])
        return "" if "TIDAK_DITEMUKAN" in out else out

    def judge_grounding(self, question: str, context: str) -> float:
        prompt = ("Apakah KONTEKS berikut memuat informasi yang cukup untuk menjawab PERTANYAAN? "
                  'Balas JSON saja: {"score": angka 0-1}.\n\n'
                  f"KONTEKS:\n{context}\n\nPERTANYAAN: {question}")
        raw = self._chat([{"role": "user", "content": prompt}], max_tokens=20)  # error jaringan -> naik ke pipeline
        try:
            return float(json.loads(raw[raw.find("{"): raw.rfind("}") + 1])["score"])
        except (ValueError, KeyError):
            return 0.0   # jawaban juri tak terbaca -> anggap tidak terjangkar (aman: menolak)


def get_embedder():
    s = get_settings()
    return OpenAICompatEmbedder(s) if s.embedding_provider == "openai" else FakeEmbedder(s.embedding_dim)


def get_llm():
    s = get_settings()
    return OpenAICompatLLM(s) if s.llm_provider == "openai" else FakeLLM()
