from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.text import no_dash
from app.models import QueryLog
from app.ratelimit import chat_limit
import time

from app.i18n import get_lang
from app.rag.pipeline import answer_question
from app.services.events import answer_fallback, answer_info
from app.schemas import AskIn, AskOut, FeedbackIn
from app.security import require_chat_access

router = APIRouter(prefix="/api/chat", tags=["percakapan"])


@router.post("/ask", response_model=AskOut, dependencies=[Depends(require_chat_access), Depends(chat_limit)])
def ask(body: AskIn, db: Session = Depends(get_db)):
    """Butuh login bila REQUIRE_STUDENT_LOGIN aktif. Log tetap tidak menyimpan identitas apa pun."""
    q = body.question.strip()
    t0 = time.perf_counter()
    lang = get_lang()

    def cards_reply(text, found):
        from app.api.events import to_out
        ms = int((time.perf_counter() - t0) * 1000)
        log = QueryLog(question=q, answer=text, refused=False, refusal_reason=None, latency_ms=ms,
                       citations=[{"event_id": e.id, "document_name": f"Info Kampus: {e.title}"} for e in found])
        db.add(log)
        db.commit()
        return AskOut(log_id=log.id, answer=no_dash(text), refused=False, citations=[],
                      events=[to_out(e, lang).model_dump(mode="json") for e in found], latency_ms=ms)

    # 1) Kabar/jadwal/hasil ("seminar terdekat?", "pemenang lomba Dies Natalis?") -> Info Kampus
    info = answer_info(db, q, lang)
    if info and info[1]:
        return cards_reply(*info)

    # 2) Aturan & panduan -> dokumen resmi (dengan kutipan halaman)
    r = answer_question(db, q)
    if r.refused:
        if info:                             # pertanyaan Info Kampus, tapi belum ada info & dokumen tak menjawab
            r.answer, r.refused, r.refusal_reason, r.citations = info[0], False, "info_kampus_kosong", []
        elif fb := answer_fallback(db, q, lang):
            return cards_reply(*fb)          # mis. "syarat beasiswa X": aturan tak ada, poster beasiswanya ada
    log = QueryLog(question=q, answer=r.answer, refused=r.refused,
                   refusal_reason=r.refusal_reason, top_similarity=r.top_similarity,
                   grounding_score=r.grounding_score, citations=r.citations, latency_ms=r.latency_ms)
    db.add(log)
    db.commit()
    return AskOut(log_id=log.id, answer=no_dash(r.answer), refused=r.refused, refusal_reason=r.refusal_reason,
                  citations=r.citations, events=[] if info else None, latency_ms=r.latency_ms)


@router.post("/{log_id}/feedback", status_code=204, dependencies=[Depends(require_chat_access)])
def feedback(log_id: int, body: FeedbackIn, db: Session = Depends(get_db)):
    log = db.get(QueryLog, log_id)
    if not log:
        raise HTTPException(404, "Tidak ditemukan")
    log.feedback = body.value
    db.commit()
