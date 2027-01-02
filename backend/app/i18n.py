"""Bahasa per permintaan: id (default), en, zh.

Frontend mengirim `Accept-Language: id|en|zh` di setiap permintaan. Middleware
menyimpannya di contextvar, lalu:
  * `answer_language_instruction()` menambahkan instruksi bahasa ke prompt LLM,
  * `localize()` menerjemahkan pesan penolakan dan pesan error (`detail`) yang
    ditulis dalam Bahasa Indonesia di kode, jadi raise HTTPException tidak perlu diubah.
Pesan yang tidak ada di kamus tetap tampil dalam Bahasa Indonesia.
"""
import json
import re
from contextvars import ContextVar

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

LANGS = ("id", "en", "zh")
current_lang: ContextVar[str] = ContextVar("current_lang", default="id")


def parse_lang(header: str | None) -> str:
    """'en', 'en-US,en;q=0.9', 'zh-CN' -> 'en' / 'zh'. Lainnya -> 'id'."""
    for part in (header or "").split(","):
        code = part.split(";")[0].strip().lower()[:2]
        if code in LANGS:
            return code
    return "id"


def get_lang() -> str:
    return current_lang.get()


# ---------- Instruksi bahasa untuk LLM ----------

_ANSWER_LANG = {
    "en": ("Write the entire answer in clear English. The source documents are in Indonesian: translate their "
           "meaning faithfully, but keep document titles, article/section numbers (Pasal, BAB), dates and the [n] "
           "citation markers exactly as they are. If you refuse, refuse in English."),
    "zh": ("请用简体中文完整回答。来源文件是印尼语：请忠实翻译其含义，但文件标题、条款编号（Pasal、BAB）、日期和 [n] 引用标记"
           "保持原样。如果无法回答，也请用简体中文说明。"),
}


def answer_language_instruction(lang: str | None = None) -> str:
    return _ANSWER_LANG.get(lang or get_lang(), "")


# ---------- Kamus pesan ----------
# (pola regex Bahasa Indonesia, {bahasa: templat}) - grup tangkapan dipakai sebagai {0}, {1}, ...
_MESSAGES: list[tuple[str, dict[str, str]]] = [
    # Penolakan jawaban
    (r"Maaf, Pandu tidak menemukan jawaban atas pertanyaan ini di dokumen resmi yang terverifikasi\. "
     r"Silakan hubungi Bagian Akademik Fakultas Teknik UNP\.",
     {"en": "Sorry, Pandu couldn’t find an answer to this question in the verified official documents. "
            "Please contact the Academic Office of the Faculty of Engineering, UNP.",
      "zh": "抱歉，Pandu 在已验证的官方文件中没有找到这个问题的答案。请联系 UNP 工程学院教务处。"}),
    (r"Pandu tidak menemukan bagian dokumen Anda yang menjawab pertanyaan ini\. "
     r"Coba gunakan kata-kata yang ada di dokumen, atau tanyakan bagian yang lebih spesifik\.",
     {"en": "Pandu couldn’t find the part of your document that answers this. Try using words that appear in "
            "the document, or ask about a more specific part.",
      "zh": "Pandu 没有在您的文件中找到能回答这个问题的部分。请尝试使用文件中出现的词语，或询问更具体的内容。"}),
    # Akun
    (r"Email atau kata sandi salah", {"en": "Incorrect email or password", "zh": "邮箱或密码错误"}),
    (r"Kata sandi saat ini salah", {"en": "Your current password is incorrect", "zh": "当前密码错误"}),
    (r"Kata sandi salah", {"en": "Incorrect password", "zh": "密码错误"}),
    (r"Kata sandi baru harus berbeda dari yang lama", {"en": "The new password must be different from the old one",
                                                      "zh": "新密码不能与旧密码相同"}),
    (r"Akun dinonaktifkan\. Hubungi admin akademik\.", {"en": "This account is disabled. Contact the academic admin.",
                                                      "zh": "该账号已停用，请联系教务管理员。"}),
    (r"Akun admin tidak bisa dihapus dari sini\.", {"en": "Admin accounts can’t be deleted here.",
                                                   "zh": "管理员账号无法在此删除。"}),
    (r"Pendaftaran hanya untuk email (.+)", {"en": "Sign-up is only for {0} email addresses",
                                            "zh": "仅限 {0} 邮箱注册"}),
    (r"Email sudah terdaftar\. Silakan masuk\.", {"en": "This email is already registered. Please sign in.",
                                                 "zh": "该邮箱已注册，请直接登录。"}),
    (r"Format email tidak valid", {"en": "Invalid email address", "zh": "邮箱格式无效"}),
    # Batas laju
    (r"Terlalu banyak permintaan\. Coba lagi dalam (\d+) detik\.",
     {"en": "Too many requests. Try again in {0} seconds.", "zh": "请求过于频繁，请在 {0} 秒后重试。"}),
    (r"Kuota pertanyaan harian sistem sudah habis\. Coba lagi besok\.",
     {"en": "Today’s question quota has been used up. Please try again tomorrow.", "zh": "今日提问额度已用完，请明天再试。"}),
    # Tidak ditemukan
    (r"Dokumen tidak ditemukan", {"en": "Document not found", "zh": "未找到文件"}),
    (r"Percakapan tidak ditemukan", {"en": "Conversation not found", "zh": "未找到对话"}),
    (r"FAQ tidak ditemukan", {"en": "FAQ not found", "zh": "未找到常见问题"}),
    (r"Berkas tidak tersedia", {"en": "File not available", "zh": "文件不可用"}),
    (r"Tidak ditemukan", {"en": "Not found", "zh": "未找到"}),
    # Unggahan
    (r"Ukuran berkas melebihi batas (\d+) MB", {"en": "The file exceeds the {0} MB limit", "zh": "文件超过 {0} MB 上限"}),
    (r"Berkas kosong", {"en": "The file is empty", "zh": "文件为空"}),
    (r"Berkas harus PDF", {"en": "The file must be a PDF", "zh": "文件必须是 PDF"}),
    (r"Berkas bukan ZIP/Word yang valid", {"en": "The file isn’t a valid ZIP/Word file", "zh": "不是有效的 ZIP/Word 文件"}),
    (r"Format berkas tidak dikenali", {"en": "Unrecognised file format", "zh": "无法识别的文件格式"}),
    (r"Format berkas harus PDF atau Word \(\.docx\)\. Berkas \.doc lama: buka di Word lalu Simpan Sebagai \.docx",
     {"en": "The file must be PDF or Word (.docx). Old .doc file: open it in Word and Save As .docx",
      "zh": "文件必须是 PDF 或 Word (.docx)。旧版 .doc：请在 Word 中打开并另存为 .docx"}),
    (r"Format berkas harus PDF atau Word \(\.docx\)", {"en": "The file must be PDF or Word (.docx)",
                                                      "zh": "文件必须是 PDF 或 Word (.docx)"}),
    (r"Berkas bukan dokumen Word \(\.docx\) yang valid", {"en": "This isn’t a valid Word (.docx) document",
                                                         "zh": "不是有效的 Word (.docx) 文件"}),
    (r"Dokumen Word bermakro \(\.docm\) tidak diterima\. Simpan ulang sebagai \.docx",
     {"en": "Macro-enabled Word files (.docm) aren’t accepted. Save it again as .docx",
      "zh": "不接受含宏的 Word 文件 (.docm)。请另存为 .docx"}),
    (r"Dokumen Word terkunci kata sandi\. Buka kuncinya lalu simpan ulang",
     {"en": "The Word document is password-protected. Remove the password and save it again",
      "zh": "Word 文件受密码保护。请取消密码后重新保存"}),
    (r"Berkas Word rusak atau terkunci kata sandi", {"en": "The Word file is damaged or password-protected",
                                                     "zh": "Word 文件已损坏或受密码保护"}),
    (r"Arsip ZIP rusak atau bukan berkas ZIP", {"en": "The ZIP archive is damaged or isn’t a ZIP file",
                                               "zh": "ZIP 压缩包已损坏或不是 ZIP 文件"}),
    (r"Tidak ada berkas PDF atau Word \(\.docx\) di dalam ZIP", {"en": "There are no PDF or Word (.docx) files in the ZIP",
                                                                 "zh": "ZIP 中没有 PDF 或 Word (.docx) 文件"}),
    (r"ZIP berisi (\d+) dokumen, maksimal (\d+) per unggahan", {"en": "The ZIP has {0} documents; the maximum is {1} per upload",
                                                               "zh": "ZIP 中有 {0} 份文件，每次最多 {1} 份"}),
    (r"Berkas yang sama sudah terdaftar sebagai dokumen #(\d+)", {"en": "The same file is already registered as document #{0}",
                                                                 "zh": "相同文件已登记为第 {0} 号文件"}),
    (r"Maksimal (\d+) dokumen aktif\. Hapus salah satu dokumen lama dulu\.",
     {"en": "You can have at most {0} active documents. Delete an old one first.",
      "zh": "最多可保留 {0} 份有效文件。请先删除一份旧文件。"}),
    # Registri & validasi
    (r"Dokumen belum selesai diolah \(ingest\), tidak bisa diverifikasi",
     {"en": "The document hasn’t finished processing, so it can’t be verified yet", "zh": "文件尚未处理完成，暂时无法验证"}),
    (r"Dokumen tidak memiliki berkas", {"en": "The document has no file", "zh": "该文件没有附件"}),
    (r"Masa berlaku dokumen sudah lewat", {"en": "The document’s validity period has ended", "zh": "该文件已过有效期"}),
    (r"Pengumuman wajib memiliki tanggal berakhir \(valid_until\)",
     {"en": "Announcements must have an end date", "zh": "公告必须设置截止日期"}),
    (r"valid_until harus setelah valid_from", {"en": "The end date must be after the start date",
                                              "zh": "截止日期必须晚于生效日期"}),
    (r"Set evaluasi kosong", {"en": "The evaluation set is empty", "zh": "评估题集为空"}),
    # Info Kampus
    (r"Info tidak ditemukan", {"en": "Info not found", "zh": "未找到该资讯"}),
    (r"Poster harus berupa gambar JPG, PNG, atau WebP", {"en": "The poster must be a JPG, PNG or WebP image",
                                                        "zh": "海报必须是 JPG、PNG 或 WebP 图片"}),
    (r"Poster yang sama sudah diunggah sebagai info #(\d+)", {"en": "The same poster was already uploaded as info #{0}",
                                                              "zh": "相同的海报已作为第 {0} 条资讯上传"}),
    (r"Lengkapi judul dan tanggal acara sebelum diterbitkan", {"en": "Add the event title and date before publishing",
                                                              "zh": "发布前请填写活动标题和日期"}),
    (r"Tautan harus diawali http:// atau https://", {"en": "Links must start with http:// or https://",
                                                    "zh": "链接必须以 http:// 或 https:// 开头"}),
    (r"Jam harus berformat HH:MM", {"en": "Time must be in HH:MM format", "zh": "时间格式必须为 HH:MM"}),
    (r"Waktu selesai harus setelah waktu mulai", {"en": "The end time must be after the start time",
                                                 "zh": "结束时间必须晚于开始时间"}),
    (r"Model AI belum dipasang \(LLM_PROVIDER=fake\)\. Isi detail acara secara manual\.",
     {"en": "No AI model is set up yet (LLM_PROVIDER=fake). Fill in the event details manually.",
      "zh": "尚未配置 AI 模型（LLM_PROVIDER=fake）。请手动填写活动信息。"}),
    (r"Model AI belum dipasang \(LLM_PROVIDER=fake\)\. Periksa topik, tanggal, dan ringkasan\.",
     {"en": "No AI model is set up yet (LLM_PROVIDER=fake). Check the topic, date and summary.",
      "zh": "尚未配置 AI 模型（LLM_PROVIDER=fake）。请检查主题、日期和简介。"}),
    (r"Unggah foto poster atau tempel teks pengumuman", {"en": "Upload a poster photo or paste the announcement text",
                                                        "zh": "请上传海报图片或粘贴公告文字"}),
    (r"Periksa ulang: AI kurang yakin dengan hasil bacaannya\.",
     {"en": "Double-check: the AI wasn’t confident about what it read.", "zh": "请复核：AI 对识别结果把握不大。"}),
    (r"AI gagal membaca poster\. Isi detail acara secara manual, atau coba Baca Ulang\.",
     {"en": "The AI couldn’t read the poster. Fill in the details manually, or try Read again.",
      "zh": "AI 无法识别该海报。请手动填写信息，或点击“重新识别”。"}),
]
_COMPILED = [(re.compile(rf"^{pat}$", re.S), tpl) for pat, tpl in _MESSAGES]


def localize(text: str, lang: str | None = None) -> str:
    lang = lang or get_lang()
    if lang == "id" or not isinstance(text, str):
        return text
    for rx, tpl in _COMPILED:
        m = rx.match(text.strip())
        if m and lang in tpl:
            out = tpl[lang]
            for i, g in enumerate(m.groups()):
                out = out.replace("{%d}" % i, g)
            return out
    return text


class LanguageMiddleware(BaseHTTPMiddleware):
    """Set bahasa permintaan + terjemahkan `detail` pada respons error JSON."""

    async def dispatch(self, request, call_next):
        lang = parse_lang(request.headers.get("accept-language"))
        token = current_lang.set(lang)
        try:
            response = await call_next(request)
            if lang != "id" and response.status_code >= 400 and \
                    response.headers.get("content-type", "").startswith("application/json"):
                body = b"".join([chunk async for chunk in response.body_iterator])
                try:
                    data = json.loads(body)
                    if isinstance(data, dict) and isinstance(data.get("detail"), str):
                        data["detail"] = localize(data["detail"], lang)
                        body = json.dumps(data, ensure_ascii=False).encode()
                except ValueError:
                    pass
                headers = {k: v for k, v in response.headers.items() if k.lower() != "content-length"}
                return Response(body, status_code=response.status_code, headers=headers,
                                media_type="application/json")
            return response
        finally:
            current_lang.reset(token)
