"""Gambar poster: thumbnail WebP kecil (lebar 600 px) untuk kartu, poster penuh hanya saat dibuka.

Thumbnail disimpan di samping poster asli: <nama>_t.webp. Bila belum ada, dibuat saat pertama diminta
(perlu Pillow). Tanpa Pillow, poster penuh yang dikirim (tetap jalan, hanya lebih berat).
"""
import logging
import os

log = logging.getLogger("pandu.images")
THUMB_W = 600


def thumb_path(path: str) -> str:
    return os.path.splitext(path)[0] + "_t.webp"


def ensure_thumb(path: str | None) -> str | None:
    if not path or not os.path.exists(path):
        return None
    tp = thumb_path(path)
    if os.path.exists(tp) and os.path.getmtime(tp) >= os.path.getmtime(path):
        return tp
    try:
        from PIL import Image
    except ImportError:
        return None
    try:
        with Image.open(path) as im:
            im = im.convert("RGB")
            if im.width > THUMB_W:
                im = im.resize((THUMB_W, round(im.height * THUMB_W / im.width)), Image.LANCZOS)
            im.save(tp, "WEBP", quality=72, method=4)
        return tp
    except Exception as e:  # noqa: BLE001 - gambar rusak: kirim poster asli saja
        log.warning("Thumbnail gagal dibuat untuk %s: %s", path, e)
        return None
