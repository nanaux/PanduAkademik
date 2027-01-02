"""Teks dari berkas Word (.docx) tanpa dependensi tambahan.

.docx adalah ZIP berisi XML. Teks utama ada di word/document.xml. Word tidak
menyimpan nomor halaman, jadi "halaman" di sini adalah:
  1. pemisah halaman yang ditulis penulis (Ctrl+Enter) atau yang dicatat Word
     saat terakhir menyimpan (lastRenderedPageBreak), atau
  2. kalau tidak ada sama sekali, potongan ±3.000 karakter di batas paragraf
     (kira-kira satu halaman A4).
Nomor ini yang muncul di kutipan, jadi admin sebaiknya menyimpan berkas dari
Word versi terbaru agar penanda halaman ikut tersimpan.
"""
import zipfile
import xml.etree.ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
MAX_XML_BYTES = 60 * 1024 * 1024          # batas document.xml terurai (anti zip bomb)
PSEUDO_PAGE_CHARS = 3000
DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


class DocxError(ValueError):
    pass


def check_docx(path: str) -> None:
    """Pastikan berkas ini benar .docx (bukan ZIP lain, bukan .docm bermakro, tidak terkunci)."""
    try:
        with zipfile.ZipFile(path) as zf:
            names = set(zf.namelist())
            if "word/document.xml" not in names:
                raise DocxError("Berkas bukan dokumen Word (.docx) yang valid")
            if "word/vbaProject.bin" in names:
                raise DocxError("Dokumen Word bermakro (.docm) tidak diterima. Simpan ulang sebagai .docx")
            if zf.getinfo("word/document.xml").flag_bits & 0x1:
                raise DocxError("Dokumen Word terkunci kata sandi. Buka kuncinya lalu simpan ulang")
    except zipfile.BadZipFile:
        raise DocxError("Berkas Word rusak atau terkunci kata sandi") from None


def _read_xml(zf: zipfile.ZipFile, name: str) -> bytes:
    out, size = bytearray(), 0
    with zf.open(name) as f:
        while chunk := f.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_XML_BYTES:
                raise DocxError("Isi dokumen Word terlalu besar untuk dibaca")
            out += chunk
    return bytes(out)


def _paragraph(p: ET.Element) -> tuple[str, bool]:
    """Teks satu paragraf + apakah ada pemisah halaman di dalamnya (sebelum teks)."""
    parts, page_break = [], False
    for el in p.iter():
        tag = el.tag
        if tag == f"{W}t" and el.text:
            parts.append(el.text)
        elif tag == f"{W}tab":
            parts.append("\t")
        elif tag in (f"{W}br", f"{W}cr"):
            if el.get(f"{W}type") == "page":
                page_break = page_break or not "".join(parts).strip()
                if "".join(parts).strip():
                    parts.append("\f")          # pemisah di tengah paragraf
            else:
                parts.append("\n")
        elif tag == f"{W}lastRenderedPageBreak":
            if "".join(parts).strip():
                parts.append("\f")
            else:
                page_break = True
    return "".join(parts), page_break


def _blocks(body: ET.Element):
    """Paragraf dan tabel sesuai urutan di dokumen. Tabel: satu baris per baris tabel, sel dipisah ' | '."""
    for child in body:
        if child.tag == f"{W}p":
            yield _paragraph(child)
        elif child.tag == f"{W}tbl":
            first = True
            for row in child.iter(f"{W}tr"):
                cells = []
                brk = False
                for cell in row.iter(f"{W}tc"):
                    texts = []
                    for p in cell.iter(f"{W}p"):
                        t, b = _paragraph(p)
                        brk = brk or b
                        texts.append(t.replace("\f", " "))
                    cells.append(" ".join(x.strip() for x in texts if x.strip()))
                line = " | ".join(c for c in cells if c)
                if line:
                    yield line, brk and first
                    first = False
        elif child.tag == f"{W}sdt":                 # kontrol konten (mis. daftar isi)
            content = child.find(f"{W}sdtContent")
            if content is not None:
                yield from _blocks(content)


def extract_docx_pages(path: str) -> list[str]:
    check_docx(path)
    with zipfile.ZipFile(path) as zf:
        root = ET.fromstring(_read_xml(zf, "word/document.xml"))
    body = root.find(f"{W}body")
    if body is None:
        return []

    pages, current, had_break = [], [], False
    for text, brk in _blocks(body):
        if brk and current:
            pages.append("\n".join(current))
            current, had_break = [], True
        segments = text.split("\f")
        for i, seg in enumerate(segments):
            if i > 0:
                pages.append("\n".join(current))
                current, had_break = [], True
            if seg.strip():
                current.append(seg.rstrip())
    if current:
        pages.append("\n".join(current))
    pages = [p.strip() for p in pages]

    if had_break and any(pages):
        return pages
    return _pseudo_pages("\n".join(p for p in pages if p))


def _pseudo_pages(text: str) -> list[str]:
    if not text.strip():
        return []
    out, buf, size = [], [], 0
    for para in text.split("\n"):
        if size + len(para) > PSEUDO_PAGE_CHARS and buf:
            out.append("\n".join(buf))
            buf, size = [], 0
        buf.append(para)
        size += len(para) + 1
    if buf:
        out.append("\n".join(buf))
    return out
