"""Rapikan tanda baca teks yang tampil ke pengguna: tanpa tanda pisah panjang (em dash "—").

  "A — B"      -> "A, B"           (kalimat)
  "Judul – Sub" -> "Judul: Sub"     (hanya untuk judul: en dash berspasi sebagai pemisah)
  "8–12 Okt"   -> tetap             (rentang angka)
  "文件——请"    -> "文件，请"
"""
import re

_CJK = r"[　-鿿＀-￯]"
_RANGE = re.compile(r"(\d)\s*[—–]\s*(\d)")


def no_dash(s: str | None, title: bool = False) -> str | None:
    if not s or ("—" not in s and not (title and " – " in s)):
        return s
    s = _RANGE.sub(r"\1–\2", s)                                  # rentang angka: en dash pendek
    s = re.sub(r"\s*——\s*", "，", s)
    s = re.sub(rf"(?<={_CJK})\s*—\s*|\s*—\s*(?={_CJK})", "，", s)
    if title:
        s = re.sub(r"\s+[—–]\s+", ": ", s)
    s = re.sub(r"^\s*—\s*", "", s, flags=re.M)                   # awal baris
    s = re.sub(r"\s*—\s*$", "", s, flags=re.M)                   # akhir baris
    s = re.sub(r"\s+—\s+|\s*—\s*", ", ", s)
    s = re.sub(r",\s*([,.;:!?)])", r"\1", s).replace("，，", "，")
    return s
