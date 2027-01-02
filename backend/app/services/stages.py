"""Tahap & sub-kategori Info Kampus (lapis 1) dan pengelompokan program (lapis 2).

Lapis 1 - tiap info diberi tahap sesuai topiknya:
  beasiswa : daftar -> seleksi -> wawancara -> hasil   (+ info: sosialisasi/tips)
  lomba    : daftar -> pelaksanaan -> hasil
  karier   : lowongan | jobfair | hasil
  akademik : wisuda | krs | ujian | nilai | kalender | layanan     (sub-kategori, bukan urutan)
  prestasi (kind "hasil") : tingkat kampus | provinsi | nasional | internasional

Lapis 2 - posting tentang program yang sama (mis. "Beasiswa Bank Indonesia 2026") diberi nama program yang sama
sehingga layar bisa menampilkan linimasa tahapnya.

Semua dibaca otomatis dari judul/ringkasan/isi; admin bisa menimpa (kolom stage, level, program).
"""
import re

from app.models import Event

STAGES: dict[str, tuple[str, ...]] = {
    "beasiswa": ("daftar", "seleksi", "wawancara", "hasil", "info"),
    "lomba": ("daftar", "pelaksanaan", "hasil"),
    "karier": ("lowongan", "jobfair", "hasil", "info"),
    "akademik": ("wisuda", "krs", "ujian", "nilai", "kalender", "layanan"),
}
ORDERED = ("beasiswa", "lomba")          # topik yang tahapnya berurutan (dapat dibuat linimasa)
LEVELS = ("kampus", "provinsi", "nasional", "internasional")


def _rx(p: str) -> re.Pattern:
    return re.compile(p, re.I)


_R = {
    "wawancara": _rx(r"wawancara|interview|面试"),
    "hasil_b": _rx(r"lolos|lulus seleksi|penerima|diumumkan|pengumuman hasil|hasil seleksi|hasil akhir|selamat kepada|"
                   r"awardee|terpilih|ditetapkan"),
    "seleksi": _rx(r"seleksi|tes tertulis|tes online|ujian seleksi|verifikasi|berkas|psikotes|tahap [0-9i]+|assessment"),
    "daftar": _rx(r"daftar|pendaftaran|registrasi|dibuka|open (registration|recruitment|submission)|submission|"
                  r"call for|batas akhir|deadline|kuota|link pendaftaran|apply|paling lambat|diserahkan|报名"),
    "juara": _rx(r"juara|pemenang|meraih|raih|medali|emas|perak|perunggu|winner|champion|terbaik|获奖|冠军"),
    "pelaksanaan": _rx(r"technical meeting|babak|final|semifinal|penyisihan|pelaksanaan|berlangsung|digelar|kilas balik"),
    "lowongan": _rx(r"lowongan|loker|hiring|rekrutmen|recruitment|dibutuhkan|vacancy|magang|internship|we.?re hiring"),
    "jobfair": _rx(r"job ?fair|career (fair|day|expo|hunt)|campus hiring|bursa kerja|expo karier"),
    "wisuda": _rx(r"wisuda|gladi|toga|graduation|wisudawan"),
    "krs": _rx(r"\bkrs\b|ukt|pembayaran|her.?registrasi|daftar ulang|cuti akademik|registrasi (akademik|mahasiswa)"),
    "ujian": _rx(r"\buts\b|\buas\b|ujian|minggu tenang|\bexam"),
    "nilai": _rx(r"nilai|\bkhs\b|\blhs\b|yudisium|transkrip|\bipk\b|\bips\b"),
    "kalender": _rx(r"kalender|libur|jadwal kuliah|perkuliahan|awal semester|academic calendar"),
    "intl": _rx(r"internasional|international|\basia\b|tingkat dunia|world|asean|国际"),
    "nas": _rx(r"nasional|national|tingkat indonesia|se-indonesia|pimnas|puspresnas|kemendikti|kemdikbud|全国"),
    "prov": _rx(r"provinsi|porprov|sumbar|sumatera barat|wilayah|regional|lldikti|se-sumatera|kota padang|daerah"),
}


def _text(ev: Event) -> str:
    return " ".join(x for x in (ev.title, ev.summary, (ev.content or "")[:1500]) if x)


_TALK = ("seminar", "webinar", "workshop", "kuliah_umum", "pelatihan")


def infer_stage(ev: Event) -> str | None:
    """Judul dulu (paling bisa dipercaya), lalu ringkasan. Poster pembukaan sering menuliskan seluruh jadwal
    (daftar, seleksi, wawancara, pengumuman) di ringkasannya - itu tetap tahap "daftar"."""
    topic, kind = ev.topic, ev.kind
    title, summ = ev.title or "", ev.summary or ""
    if topic == "beasiswa":
        if kind in _TALK:
            return "info"                                   # sosialisasi / tips / tanya-jawab beasiswa
        if kind == "hasil" or _R["hasil_b"].search(title):
            return "hasil"
        for key in ("wawancara", "seleksi", "daftar"):
            if _R[key].search(title):
                return key
        if kind == "wawancara":
            return "wawancara"
        if _R["daftar"].search(summ):
            return "daftar"
        for key, st in (("wawancara", "wawancara"), ("hasil_b", "hasil"), ("seleksi", "seleksi")):
            if _R[key].search(summ):
                return st
        return "daftar"
    if topic == "lomba":
        if kind == "hasil" or _R["juara"].search(title):
            return "hasil"
        if _R["daftar"].search(title) or ev.registration_url:
            return "daftar"
        if _R["pelaksanaan"].search(title):
            return "pelaksanaan"
        if _R["juara"].search(summ):
            return "hasil"
        return "daftar" if _R["daftar"].search(summ) else "pelaksanaan"
    if topic == "karier":
        if _R["jobfair"].search(title):
            return "jobfair"
        if _R["lowongan"].search(title):
            return "lowongan"
        if kind == "hasil" or _R["hasil_b"].search(title):
            return "hasil"
        if kind in ("berita", "lainnya") or kind in _TALK:
            return "info"
        return "jobfair" if _R["jobfair"].search(summ) else "lowongan"
    if topic == "akademik":
        keys = ("kalender", "wisuda", "krs", "ujian", "nilai")
        for txt in (title, summ, (ev.content or "")[:1500]):
            for key in keys:
                if _R[key].search(txt):
                    return key
        return "layanan"
    return None


def infer_level(ev: Event) -> str | None:
    """Tingkat prestasi untuk info kind "hasil" (pemenang/juara)."""
    if ev.kind != "hasil" or ev.topic in ("beasiswa", "karier"):
        return None
    head = " ".join(x for x in (ev.title, ev.summary) if x)
    for key, lvl in (("intl", "internasional"), ("nas", "nasional"), ("prov", "provinsi")):
        if _R[key].search(head):
            return lvl
    return "kampus"


# Nama program beasiswa yang umum. (pola, nama tampilan)
_PROGRAMS = [
    (_rx(r"bank indonesia|kebanksentralan|\bgenbi\b|\bbi\b"), "Beasiswa Bank Indonesia"),
    (_rx(r"baznas"), "Beasiswa Cendekia BAZNAS"),
    (_rx(r"beasiswa unggulan"), "Beasiswa Unggulan"),
    (_rx(r"beasiswa adik|adik disabilitas|afirmasi pendidikan"), "Beasiswa ADik"),
    (_rx(r"kip[- ]?k(uliah)?\b"), "KIP Kuliah"),
    (_rx(r"\blpdp\b"), "Beasiswa LPDP"),
    (_rx(r"djarum"), "Djarum Beasiswa Plus"),
    (_rx(r"bank syariah indonesia|beasiswa bsi"), "Beasiswa BSI"),
    (_rx(r"\bpmsdu\b"), "Beasiswa PMSDU"),
    (_rx(r"\blps\b|lembaga penjamin simpanan"), "Beasiswa LPS"),
    (_rx(r"\bppa\b|peningkatan prestasi akademik"), "Beasiswa PPA"),
    (_rx(r"van deventer|vdms"), "Beasiswa Van Deventer"),
]


def infer_program(ev: Event) -> str | None:
    if ev.topic != "beasiswa" or infer_stage(ev) == "info":
        return None
    head = " ".join(x for x in (ev.title, ev.summary) if x)
    for rx, name in _PROGRAMS:
        if rx.search(head):
            when = ev.start_at or ev.published_at or ev.created_at
            return f"{name} {when.year}" if when else name
    return None


def stage_of(ev: Event) -> str | None:
    allowed = STAGES.get(ev.topic, ())
    return ev.stage if ev.stage in allowed else infer_stage(ev)


def level_of(ev: Event) -> str | None:
    return ev.level if ev.level in LEVELS else infer_level(ev)


def program_of(ev: Event) -> str | None:
    return ev.program or infer_program(ev)


STAGE_LABEL = {
    "id": {"daftar": "Pendaftaran dibuka", "seleksi": "Seleksi berkas/tes", "wawancara": "Wawancara",
           "hasil": "Pengumuman", "info": "Info & tips"},
    "en": {"daftar": "Registration open", "seleksi": "Screening/test", "wawancara": "Interview",
           "hasil": "Announcement", "info": "Info & tips"},
    "zh": {"daftar": "开放报名", "seleksi": "材料审核/考试", "wawancara": "面试", "hasil": "结果公布", "info": "资讯与技巧"},
}
_PROGRESS_TEXT = {
    "id": ("{program}: tahap terbaru yang diumumkan adalah {stage}.", "Riwayat tahap:"),
    "en": ("{program}: the latest announced stage is {stage}.", "Stage history:"),
    "zh": ("{program}：最新公布的阶段是{stage}。", "阶段记录："),
}
PROGRESS_Q = _rx(r"sampai mana|sudah (sampai )?tahap|tahap(an)? (apa|berapa|mana)|status|progres|perkembangan|udah sampe|"
                 r"what stage|which stage|progress|到哪|进展|阶段")


def program_in_question(q: str) -> str | None:
    for rx, name in _PROGRAMS:
        if rx.search(q):
            return name
    return None


def progress_answer(events: list, question: str, lang: str, when_fn) -> tuple[str, list] | None:
    """"Beasiswa BI sudah sampai mana?" -> tahap terbaru program itu + riwayat. None bila tidak berlaku."""
    if not PROGRESS_Q.search(question):
        return None
    name = program_in_question(question)
    if not name:
        return None
    order = STAGES["beasiswa"]
    rows = [ev for ev in events if (program_of(ev) or "").startswith(name) and stage_of(ev) in order[:4]]
    if not rows:
        return None
    rows.sort(key=lambda ev: (order.index(stage_of(ev)), ev.published_at or ev.created_at))
    lang = lang if lang in STAGE_LABEL else "id"
    L, (head, hist) = STAGE_LABEL[lang], _PROGRESS_TEXT[lang]
    last = rows[-1]
    lines = [head.format(program=program_of(last), stage=L[stage_of(last)]), hist]
    for ev in rows:
        when = when_fn(ev, lang) if ev.start_at else ""
        lines.append(f"- {L[stage_of(ev)]}: {ev.title}" + (f" ({when})" if when else ""))
    return "\n".join(lines), list(reversed(rows))
