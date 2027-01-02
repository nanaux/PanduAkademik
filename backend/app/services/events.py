"""Info Kampus: normalisasi hasil baca AI, masa tayang, acara mendatang, info terbaru, dan jawaban chat.

Dua jenis bahan Pandu:
  * Dokumen resmi (PDF/Word)  -> aturan & panduan, dijawab dengan kutipan halaman (app/rag).
  * Info Kampus (modul ini)   -> kabar bertanggal: seminar, lomba/Dies Natalis, beasiswa (pendaftaran,
                                  wawancara, penerima), KKN, maba, berita. Dijawab dengan kartu poster.
"""
import re
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Event, EventStatus

WIB = timezone(timedelta(hours=7), "WIB")      # Asia/Jakarta, tanpa DST (tak perlu tzdata di Windows)
TOPICS = ("akademik", "maba", "kkn", "beasiswa", "lomba", "seminar", "karier", "berita")
KINDS = ("seminar", "webinar", "workshop", "kuliah_umum", "pelatihan", "lomba", "wawancara", "hasil",
         "pengumuman", "berita", "lainnya")
MODES = ("online", "offline", "hybrid")
NEWS_DAYS = 30          # berita/pengumuman tanpa tanggal acara tampil 30 hari sejak terbit
RESULT_DAYS = 90        # pengumuman pemenang/penerima tampil lebih lama
KARIER_DAYS = 60        # lowongan kerja/magang tanpa tanggal: tampil 60 hari (admin bisa isi tanggal tutup)

_KIND_TOPIC = {"seminar": "seminar", "webinar": "seminar", "workshop": "seminar", "kuliah_umum": "seminar",
               "pelatihan": "seminar", "lomba": "lomba", "berita": "berita"}


def aware(dt: datetime | None) -> datetime | None:
    """SQLite membuang zona waktu: anggap UTC."""
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def to_wib(dt: datetime | None) -> datetime | None:
    dt = aware(dt)
    return dt.astimezone(WIB) if dt else None


def _parse_date(v) -> date | None:
    if not v or not isinstance(v, str):
        return None
    try:
        return date.fromisoformat(v.strip()[:10])
    except ValueError:
        return None


def _parse_time(v) -> time | None:
    if not v or not isinstance(v, str):
        return None
    m = re.match(r"^\s*(\d{1,2})[.:](\d{2})", v)
    if not m:
        return None
    h, mi = int(m.group(1)), int(m.group(2))
    return time(h, mi) if h < 24 and mi < 60 else None


def compose(d: date | None, t: time | None) -> datetime | None:
    """Tanggal + jam WIB -> datetime UTC. Jam kosong = 00:00 (acara sehari penuh)."""
    if not d:
        return None
    return datetime.combine(d, t or time(0, 0), tzinfo=WIB).astimezone(timezone.utc)


def _clean_url(v) -> str | None:
    v = (v or "").strip() if isinstance(v, str) else ""
    return v[:500] if re.match(r"^https?://\S+$", v) else None


def _clip(v, n) -> str | None:
    return v.strip()[:n] if isinstance(v, str) and v.strip() else None


# Topik "beasiswa" hanya untuk pendaftaran/seleksi/wawancara/pengumuman penerima. Kegiatan organisasi penerima
# beasiswa (mis. GenBI: pelantikan, edukasi, kilas balik) adalah berita.
_SCHOLAR_CALL = re.compile(r"daftar|pendaftaran|seleksi|wawancara|interview|lolos|lulus|penerima|syarat|berkas|"
                           r"batas|deadline|dibuka|buka|kuota|pengumuman hasil|apply|registration|奖学金申请", re.I)


def _is_scholarship_call(ev: Event, raw: dict) -> bool:
    if ev.kind in ("hasil", "wawancara"):
        return True
    text = " ".join(str(x or "") for x in (raw.get("title"), raw.get("summary_id"), raw.get("summary")))
    return bool(_SCHOLAR_CALL.search(text))


def apply_extraction(ev: Event, raw: dict) -> None:
    """Isi field dari hasil baca AI. Field yang sudah diisi admin tidak ditimpa."""
    ev.extracted = {k: v for k, v in raw.items() if not k.startswith("_")}
    d, t = _parse_date(raw.get("start_date")), _parse_time(raw.get("start_time"))
    ed, et = _parse_date(raw.get("end_date")), _parse_time(raw.get("end_time"))
    if not ev.title:
        ev.title = _clip(raw.get("title"), 300) or ""
    kind = str(raw.get("kind") or "").lower().strip().replace(" ", "_")
    if kind in KINDS:
        ev.kind = kind
    topic = str(raw.get("topic") or "").lower().strip()
    ev.topic = topic if topic in TOPICS else _KIND_TOPIC.get(ev.kind, ev.topic or "berita")
    if ev.topic == "beasiswa" and not _is_scholarship_call(ev, raw):
        ev.topic = "berita"
    if not ev.start_at and d:
        ev.start_at, ev.all_day = compose(d, t), t is None
    if not ev.end_at and (ed or et) and (ed or d):
        ev.end_at = compose(ed or d, et or (None if ed is None else time(23, 59)))
    mode = str(raw.get("mode") or "").lower().strip()
    if mode in MODES:
        ev.mode = mode
    ev.location = ev.location or _clip(raw.get("location"), 300)
    ev.organizer = ev.organizer or _clip(raw.get("organizer"), 300)
    ev.registration_url = ev.registration_url or _clean_url(raw.get("registration_url"))
    ev.fee = ev.fee or _clip(raw.get("fee"), 120)
    ev.content = ev.content or _clip(raw.get("content"), 20000)
    ev.summary = ev.summary or _clip(raw.get("summary_id") or raw.get("summary"), 2000)
    ev.summary_en = ev.summary_en or _clip(raw.get("summary_en"), 2000)
    ev.summary_zh = ev.summary_zh or _clip(raw.get("summary_zh"), 2000)
    speakers = raw.get("speakers")
    if isinstance(speakers, list) and speakers and ev.summary and "Narasumber" not in ev.summary:
        names = ", ".join(str(x) for x in speakers[:4] if x)
        if names:
            ev.summary = f"{ev.summary} Narasumber: {names}."


# ---------- Masa tayang ----------

def ends_at(ev: Event) -> datetime | None:
    """Kapan acara selesai: end_at, atau akhir hari start_at (acara tanpa jam / tanpa jam selesai)."""
    if ev.end_at:
        return aware(ev.end_at)
    if not ev.start_at:
        return None
    start = to_wib(ev.start_at)
    return datetime.combine(start.date(), time(23, 59), tzinfo=WIB).astimezone(timezone.utc)


def visible_until(ev: Event) -> datetime | None:
    """Sampai kapan info ditawarkan ke mahasiswa.
    expires_at (diisi admin) > selesai acara > terbit + 30 hari (90 hari untuk pengumuman hasil)."""
    if ev.expires_at:
        return aware(ev.expires_at)
    end = ends_at(ev)
    if end:
        return end
    base = aware(ev.published_at or ev.created_at)
    days = RESULT_DAYS if ev.kind == "hasil" else KARIER_DAYS if ev.topic == "karier" else NEWS_DAYS
    return base + timedelta(days=days) if base else None


def is_past(ev: Event, now: datetime | None = None) -> bool:
    end = visible_until(ev)
    return bool(end and end < (now or datetime.now(timezone.utc)))


def _published(db: Session) -> list[Event]:
    return db.scalars(select(Event).where(Event.status == EventStatus.PUBLISHED)).all()


def upcoming(db: Session, now: datetime | None = None, kinds: tuple[str, ...] | None = None,
             modes: tuple[str, ...] | None = None, until: datetime | None = None,
             since: datetime | None = None, topics: tuple[str, ...] | None = None) -> list[Event]:
    """Info bertanggal (acara, batas pendaftaran, jadwal wawancara) yang belum lewat, urut dari yang terdekat."""
    now = now or datetime.now(timezone.utc)
    out = []
    for ev in _published(db):
        if not ev.start_at or is_past(ev, now):
            continue
        if kinds and ev.kind not in kinds:
            continue
        if topics and ev.topic not in topics:
            continue
        if modes and ev.mode not in modes:
            continue
        if until and aware(ev.start_at) >= until:
            continue
        if since and ends_at(ev) < since:
            continue
        out.append(ev)
    return sorted(out, key=lambda e: aware(e.start_at))


def latest(db: Session, now: datetime | None = None, topics: tuple[str, ...] | None = None,
           kinds: tuple[str, ...] | None = None) -> list[Event]:
    """Semua info yang masih tayang, terbaru dulu (berita, pengumuman, hasil, juga acara)."""
    now = now or datetime.now(timezone.utc)
    rows = [ev for ev in _published(db) if not is_past(ev, now)
            and (not topics or ev.topic in topics) and (not kinds or ev.kind in kinds)]
    return sorted(rows, key=lambda e: aware(e.published_at or e.created_at), reverse=True)


# ---------- Memahami pertanyaan ----------

_TOPIC_WORDS = [
    ("beasiswa", r"beasiswa|scholarship|kip[- ]?k|bidikmisi|奖学金|助学金"),
    ("kkn", r"\bkkn\b|kuliah kerja nyata|community service program|社区服务"),
    ("maba", r"\bmaba\b|mahasiswa baru|pkkmb|ospek|daftar ulang|new students?|freshm[ae]n|orientation|新生|迎新"),
    ("lomba", r"lomba|kompetisi|dies natalis|juara|pemenang|competition|contest|winners?|比赛|竞赛|校庆|获奖"),
    ("seminar", r"seminar|webinar|workshop|lokakarya|pelatihan|talk ?show|kuliah (umum|tamu)|bootcamp|konferensi|"
                r"simposium|conference|training|研讨会|讲座|工作坊|培训|会议"),
    ("akademik", r"\bkrs\b|yudisium|wisuda|kalender akademik|perkuliahan|graduation|毕业典礼"),
    ("karier", r"lowongan|\bloker\b|karir|karier|pekerjaan|lapangan kerja|dunia kerja|campus hiring|job ?fair|"
               r"\bjobs?\b|vacanc|hiring|career|招聘|职位|就业|实习"),
    ("berita", r"berita|kabar|news|新闻|资讯"),
]
_TOPIC_RX = [(t, re.compile(p, re.I)) for t, p in _TOPIC_WORDS]

# Ingin tahu kabar/jadwal/hasil (Info Kampus), bukan aturan
_NEWS = re.compile(r"terbaru|terkini|baru(-| )baru ini|berita|kabar|info|pengumuman|diumumkan|hasil|pemenang|juara|"
                   r"penerima|lolos|lulus seleksi|wawancara|interview|dibuka|buka pendaftaran|kapan|jadwal|terdekat|"
                   r"minggu ini|bulan ini|hari ini|besok|ada (apa|acara|lomba|seminar|beasiswa)|"
                   r"latest|recent|news|announce|result|winner|recipient|when|schedule|upcoming|"
                   r"最新|最近|新闻|公告|结果|获奖|名单|面试|什么时候|何时|日程|安排", re.I)
# Pertanyaan aturan -> dokumen resmi dulu
_RULES = re.compile(r"syarat|ketentuan|prosedur|pedoman|aturan|tata cara|cara (mendaftar|daftar|mengajukan)|"
                    r"berapa (ipk|sks)|dokumen apa|berkas apa|seminar\s+(proposal|hasil|skripsi|tugas akhir|ta|kp|pkl)\b|"
                    r"requirement|eligib|regulation|procedure|how (do|to) (i )?(apply|register)|条件|要求|规定|流程|如何申请", re.I)
_ANNOUNCE = re.compile(r"terbaru|terkini|berita|kabar|pengumuman|diumumkan|info(rmasi)? terbaru|latest|news|announce|"
                       r"最新|新闻|公告", re.I)
_RESULT = re.compile(r"hasil|pemenang|juara|penerima|lolos|lulus seleksi|siapa saja|daftar nama|"
                     r"result|winner|recipient|who (won|got|received)|获奖|名单|结果|获得者", re.I)
_INTERVIEW = re.compile(r"wawancara|interview|seleksi|面试", re.I)
_EVENT = re.compile(r"seminar|webinar|workshop|lokakarya|pelatihan|talk ?show|kuliah (umum|tamu)|lomba|kompetisi|"
                    r"acara|event|kegiatan|sosialisasi|bootcamp|festival|expo|konferensi|simposium|"
                    r"conference|competition|training|研讨会|讲座|活动|工作坊|比赛|竞赛|会议|培训", re.I)
_UPCOMING = re.compile(r"kapan|terdekat|akan datang|mendatang|jadwal|minggu (ini|depan)|bulan (ini|depan)|hari ini|besok|"
                       r"ada (apa|acara|seminar|lomba)|when|next|upcoming|soon|this (week|month)|today|tomorrow|"
                       r"什么时候|最近|即将|本周|下周|本月|下个月|今天|明天", re.I)
_STOP = set("""apa yang dan di ke dari untuk dengan pada adalah ini itu atau dalam kapan siapa ada info informasi
terbaru terdekat tentang soal mengenai berita pengumuman saja sudah belum akan bisa tolong mohon dong ya kak min admin
what when who is are the a an of for about latest news any there""".split())


def detect_topics(q: str) -> tuple[str, ...] | None:
    found = tuple(t for t, rx in _TOPIC_RX if rx.search(q))
    return found or None


def wants_info(q: str) -> bool:
    """Pertanyaan ini sebaiknya dijawab dari Info Kampus (kabar, jadwal, hasil), bukan dokumen aturan."""
    if _RULES.search(q) and not _RESULT.search(q) and not _INTERVIEW.search(q):
        return False
    topics = detect_topics(q)
    if topics and "karier" in topics:
        return True             # "ada lowongan kerja apa?" -> Info Kampus (info karier)
    if topics == ("akademik",) and not _EVENT.search(q) and not _ANNOUNCE.search(q):
        return False            # "kapan perkuliahan dimulai?" -> Kalender Akademik (dokumen resmi)
    return bool(_EVENT.search(q) or (detect_topics(q) and _NEWS.search(q)) or re.search(r"berita|news|新闻", q, re.I))


def is_event_question(q: str) -> bool:      # dipertahankan untuk kompatibilitas
    return wants_info(q)


def _window(q: str, now: datetime) -> tuple[datetime | None, datetime | None]:
    """Rentang waktu yang diminta ('hari ini', 'minggu ini', 'bulan depan', ...) dalam UTC."""
    today = now.astimezone(WIB).date()
    start_of = lambda d: datetime.combine(d, time(0, 0), tzinfo=WIB).astimezone(timezone.utc)  # noqa: E731
    ql = q.lower()
    if re.search(r"hari ini|today|今天", ql):
        return start_of(today), start_of(today + timedelta(days=1))
    if re.search(r"besok|tomorrow|明天", ql):
        return start_of(today + timedelta(days=1)), start_of(today + timedelta(days=2))
    monday = today - timedelta(days=today.weekday())
    if re.search(r"minggu depan|pekan depan|next week|下周|下星期", ql):
        return start_of(monday + timedelta(days=7)), start_of(monday + timedelta(days=14))
    if re.search(r"minggu ini|pekan ini|this week|本周|这周|这星期", ql):
        return start_of(today), start_of(monday + timedelta(days=7))
    first = today.replace(day=1)
    nxt = (first + timedelta(days=32)).replace(day=1)
    if re.search(r"bulan depan|next month|下个月|下月", ql):
        return start_of(nxt), start_of((nxt + timedelta(days=32)).replace(day=1))
    if re.search(r"bulan ini|this month|本月|这个月", ql):
        return start_of(today), start_of(nxt)
    return None, None


def _modes(q: str) -> tuple[str, ...] | None:
    ql = q.lower()
    if re.search(r"\bonline\b|daring|webinar|zoom|线上|网络", ql):
        return ("online", "hybrid")
    if re.search(r"\boffline\b|luring|tatap muka|langsung di kampus|线下|现场", ql):
        return ("offline", "hybrid")
    return None


def _tokens(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]{3,}", (text or "").lower()) if w not in _STOP}


def _score(ev: Event, words: set[str]) -> int:
    hay = _tokens(" ".join(filter(None, [ev.title, ev.summary, ev.content, ev.organizer, ev.location])))
    return len(words & hay)


# ---------- Jawaban ----------

_TOPIC_LABEL = {
    "id": {"akademik": "akademik", "maba": "mahasiswa baru", "kkn": "KKN", "beasiswa": "beasiswa",
           "lomba": "lomba", "seminar": "seminar & acara", "karier": "karier & lowongan kerja",
           "berita": "berita kampus"},
    "en": {"akademik": "academics", "maba": "new students", "kkn": "KKN", "beasiswa": "scholarships",
           "lomba": "competitions", "seminar": "seminars & events", "karier": "careers & jobs",
           "berita": "campus news"},
    "zh": {"akademik": "学业", "maba": "新生", "kkn": "KKN", "beasiswa": "奖学金", "lomba": "比赛",
           "seminar": "研讨会与活动", "karier": "职业与招聘", "berita": "校园新闻"},
}
_TEXT = {
    "id": {"intro": "Ini {n} acara terdekat yang sudah diumumkan:", "one": "Acara terdekat yang sudah diumumkan:",
           "next": "Paling dekat: {title}, {when}, {where} ({mode}).",
           "news_intro": "Ini {n} info {topic} terbaru dari sumber resmi:", "news_one": "Info {topic} terbaru dari sumber resmi:",
           "news_first": "Terbaru: {title}{when}.", "result_hint": "Daftar lengkap ada di poster/pengumuman di bawah.",
           "none": "Belum ada info {topic} yang sesuai dari admin Pandu. Pantau terus halaman Info Kampus, ya.",
           "none_window": "Belum ada acara yang diumumkan untuk waktu itu. Acara terdekat berikutnya:",
           "online": "online", "offline": "offline", "hybrid": "hybrid", "tba": "tempat belum diumumkan",
           "any": "kampus",
           "fallback": "Pandu tidak menemukan jawabannya di dokumen resmi, tetapi ada info {topic} terbaru yang mungkin membantu:"},
    "en": {"intro": "Here are the {n} nearest announced events:", "one": "The nearest announced event:",
           "next": "Nearest: {title}, {when}, {where} ({mode}).",
           "news_intro": "Here are the {n} latest {topic} updates from official sources:",
           "news_one": "The latest {topic} update from official sources:",
           "news_first": "Latest: {title}{when}.", "result_hint": "The full list is on the poster/announcement below.",
           "none": "No matching {topic} updates have been announced yet. Keep an eye on the Campus Info page.",
           "none_window": "Nothing has been announced for that time. The next upcoming event:",
           "online": "online", "offline": "on campus", "hybrid": "hybrid", "tba": "venue to be announced",
           "any": "campus",
           "fallback": "Pandu couldn’t find this in the official documents, but these recent {topic} updates may help:"},
    "zh": {"intro": "以下是最近已公布的 {n} 个活动：", "one": "最近已公布的活动：",
           "next": "最近的一场：{title}，{when}，{where}（{mode}）。",
           "news_intro": "以下是来自官方来源的 {n} 条最新{topic}资讯：", "news_one": "来自官方来源的最新{topic}资讯：",
           "news_first": "最新：{title}{when}。", "result_hint": "完整名单请见下方海报/公告。",
           "none": "目前还没有符合条件的{topic}资讯。请留意“校园资讯”页面。",
           "none_window": "该时间段暂无已公布的活动。接下来最近的活动：",
           "online": "线上", "offline": "线下", "hybrid": "线上线下结合", "tba": "地点待定", "any": "校园",
           "fallback": "Pandu 没有在官方文件中找到答案，但以下最新{topic}资讯或许有帮助："},
}
_MONTHS = {
    "id": ("Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"),
    "en": ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"),
}
_DAYS = {"id": ("Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"),
         "en": ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"),
         "zh": ("周一", "周二", "周三", "周四", "周五", "周六", "周日")}


def format_when(ev: Event, lang: str) -> str:
    s = to_wib(ev.start_at)
    if not s:
        return ""
    day = _DAYS[lang][s.weekday()]
    if lang == "zh":
        d = f"{s.year}年{s.month}月{s.day}日（{day}）"
        return d if ev.all_day else f"{d} {s:%H:%M} WIB"
    d = f"{day}, {s.day} {_MONTHS[lang][s.month - 1]} {s.year}" if lang == "id" \
        else f"{day}, {_MONTHS['en'][s.month - 1]} {s.day}, {s.year}"
    if ev.all_day:
        return d
    hm = f"{s:%H.%M}" if lang == "id" else f"{s:%H:%M}"
    return f"{d}, {hm} WIB"


def answer_info(db: Session, question: str, lang: str, limit: int = 3) -> tuple[str, list[Event]] | None:
    """Jawaban Info Kampus: (teks, daftar info). None = bukan pertanyaan Info Kampus.
    Daftar kosong = pertanyaan Info Kampus tapi belum ada info yang cocok (pemanggil boleh mencoba dokumen resmi)."""
    if not wants_info(question):
        return None
    lang = lang if lang in _TEXT else "id"
    T, L = _TEXT[lang], _TOPIC_LABEL[lang]
    now = datetime.now(timezone.utc)
    from app.services import stages as stg
    prog = stg.progress_answer(_published(db), question, lang, format_when)
    if prog:
        return prog[0], prog[1][:limit]
    topics = detect_topics(question)
    # "seminar" dan "berita" adalah topik umum; untuk topik khusus (beasiswa, KKN, ...) jangan dicampur
    specific = tuple(t for t in (topics or ()) if t not in ("berita",)) or None
    topic_label = L[specific[0]] if specific else (L["berita"] if topics else T["any"])
    words = _tokens(question)

    wants_result = bool(_RESULT.search(question))
    wants_dates = bool(_UPCOMING.search(question)) and not wants_result
    is_event = bool(_EVENT.search(question)) and not wants_result

    # 1) Pertanyaan jadwal/acara -> info bertanggal yang belum lewat
    if wants_dates or (is_event and not re.search(r"terbaru|latest|最新|berita|news", question, re.I)):
        since, until = _window(question, now)
        kinds = ("wawancara",) if _INTERVIEW.search(question) else None
        if not kinds and re.search(r"lomba|kompetisi|competition|比赛|竞赛", question, re.I):
            kinds = ("lomba",)
        found = upcoming(db, now, kinds=kinds, modes=_modes(question), until=until, since=since, topics=specific)
        prefix = ""
        if not found and (since or until):
            found = upcoming(db, now, kinds=kinds, modes=_modes(question), topics=specific)
            prefix = T["none_window"]
        if found:
            found = found[:limit]
            first = found[0]
            line = T["next"].format(title=first.title, when=format_when(first, lang),
                                    where=first.location or T["tba"], mode=T[first.mode])
            head = prefix or (T["one"] if len(found) == 1 else T["intro"].format(n=len(found)))
            return f"{head}\n{line}", found

    # 2) Kabar/pengumuman/hasil -> info terbaru yang masih tayang, paling relevan dulu
    pool = latest(db, now, topics=specific, kinds=("hasil",) if wants_result else None)
    if wants_result and not pool:
        pool = latest(db, now, topics=specific)
    if words:
        scored = [(ev, _score(ev, words - set(_TOPIC_LABEL["id"]))) for ev in pool]
        if any(sc for _, sc in scored):
            pool = [ev for ev, sc in sorted(scored, key=lambda x: -x[1]) if sc] or pool
    if not pool:
        return T["none"].format(topic=topic_label), []
    found = pool[:limit]
    first = found[0]
    when = f" ({format_when(first, lang)})" if first.start_at else ""
    head = T["news_one" if len(found) == 1 else "news_intro"].format(n=len(found), topic=topic_label)
    text = f"{head}\n{T['news_first'].format(title=first.title, when=when)}"
    if wants_result:
        text += "\n" + T["result_hint"]
    return text, found


def answer_events(db: Session, question: str, lang: str, limit: int = 3):   # nama lama
    return answer_info(db, question, lang, limit)


def answer_fallback(db: Session, question: str, lang: str, limit: int = 3) -> tuple[str, list[Event]] | None:
    """Dokumen resmi tidak menjawab, tapi pertanyaannya menyebut topik Info Kampus (mis. "syarat beasiswa X"):
    tawarkan info terbaru topik itu, misalnya poster pendaftaran beasiswanya."""
    topics = detect_topics(question)
    specific = tuple(t for t in (topics or ()) if t != "berita")
    if not specific:
        return None
    pool = latest(db, topics=specific)
    words = _tokens(question)
    scored = sorted(((ev, _score(ev, words)) for ev in pool), key=lambda x: -x[1])
    pool = [ev for ev, sc in scored if sc] or pool
    if not pool:
        return None
    lang = lang if lang in _TEXT else "id"
    return _TEXT[lang]["fallback"].format(topic=_TOPIC_LABEL[lang][specific[0]]), pool[:limit]
