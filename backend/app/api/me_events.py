"""Fitur pribadi Info Kampus: simpan (favorit), langganan topik, dan notifikasi.

Notifikasi dihitung saat diminta (tanpa antrean/server push):
  - pengingat: info yang disimpan dan acaranya mulai dalam 36 jam ke depan (H-1 & hari-H)
  - info baru: info terbit bertopik yang dilangganinya, sejak ia berlangganan (maks. 14 hari ke belakang)
Aplikasi web menanyakan /api/me/notifications berkala dan bisa menampilkan notifikasi browser.
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.events import to_out
from app.db import get_db
from app.models import Event, EventStatus, NotificationState, SavedEvent, SupportTicket, TopicSubscription, User
from app.security import require_user
from app.services import events as svc

router = APIRouter(prefix="/api/me", tags=["info kampus pribadi"])
REMIND_HOURS = 36
NEW_DAYS = 14


def _published_event(db: Session, event_id: int) -> Event:
    ev = db.get(Event, event_id)
    if not ev or ev.status != EventStatus.PUBLISHED:
        raise HTTPException(404, "Info tidak ditemukan")
    return ev


# ---------- Simpan / favorit ----------

@router.get("/saved")
def list_saved(db: Session = Depends(get_db), user: User = Depends(require_user)):
    rows = db.execute(select(SavedEvent, Event).join(Event, Event.id == SavedEvent.event_id)
                      .where(SavedEvent.user_id == user.id, Event.status == EventStatus.PUBLISHED)
                      .order_by(SavedEvent.created_at.desc())).all()
    return [{**to_out(ev).model_dump(mode="json"), "remind": s.remind} for s, ev in rows]


@router.get("/saved/ids")
def saved_ids(db: Session = Depends(get_db), user: User = Depends(require_user)):
    return list(db.scalars(select(SavedEvent.event_id).where(SavedEvent.user_id == user.id)))


class SaveIn(BaseModel):
    remind: bool = True


@router.post("/saved/{event_id}", status_code=201)
def save(event_id: int, body: SaveIn | None = None, db: Session = Depends(get_db), user: User = Depends(require_user)):
    _published_event(db, event_id)
    row = db.scalar(select(SavedEvent).where(SavedEvent.user_id == user.id, SavedEvent.event_id == event_id))
    if not row:
        row = SavedEvent(user_id=user.id, event_id=event_id)
        db.add(row)
    row.remind = True if body is None else body.remind
    db.commit()
    return {"event_id": event_id, "remind": row.remind}


@router.delete("/saved/{event_id}", status_code=204)
def unsave(event_id: int, db: Session = Depends(get_db), user: User = Depends(require_user)):
    db.execute(delete(SavedEvent).where(SavedEvent.user_id == user.id, SavedEvent.event_id == event_id))
    db.commit()


# ---------- Langganan topik ----------

class SubsIn(BaseModel):
    topics: list[str]


@router.get("/subscriptions")
def get_subs(db: Session = Depends(get_db), user: User = Depends(require_user)):
    return {"topics": list(db.scalars(select(TopicSubscription.topic).where(TopicSubscription.user_id == user.id)))}


@router.put("/subscriptions")
def put_subs(body: SubsIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    want = {t for t in body.topics if t in svc.TOPICS}
    have = {s.topic: s for s in db.scalars(select(TopicSubscription).where(TopicSubscription.user_id == user.id))}
    for t, s in have.items():
        if t not in want:
            db.delete(s)
    for t in want - set(have):
        db.add(TopicSubscription(user_id=user.id, topic=t))
    db.commit()
    return {"topics": sorted(want)}


# ---------- Notifikasi ----------

def _aware(dt):
    return svc.aware(dt) if dt else None


def build_notifications(db: Session, user: User, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    state = db.get(NotificationState, user.id)
    seen = _aware(state.seen_at) if state else None
    items = []

    saved = db.execute(select(SavedEvent, Event).join(Event, Event.id == SavedEvent.event_id)
                       .where(SavedEvent.user_id == user.id, SavedEvent.remind.is_(True),
                              Event.status == EventStatus.PUBLISHED)).all()
    for s, ev in saved:
        start = _aware(ev.start_at)
        if not start or svc.is_past(ev, now) or start - now > timedelta(hours=REMIND_HOURS):
            continue
        at = max(start - timedelta(hours=REMIND_HOURS), _aware(s.created_at) or now)
        items.append({"type": "reminder", "at": at, "event": ev,
                      "when": "today" if svc.to_wib(start).date() <= svc.to_wib(now).date() else "tomorrow"})

    subs = {t.topic: _aware(t.created_at) for t in
            db.scalars(select(TopicSubscription).where(TopicSubscription.user_id == user.id))}
    if subs:
        floor = now - timedelta(days=NEW_DAYS)
        reminded = {it["event"].id for it in items}
        for ev in db.scalars(select(Event).where(Event.status == EventStatus.PUBLISHED,
                                                 Event.topic.in_(list(subs)))):
            pub = _aware(ev.published_at or ev.created_at)
            if not pub or ev.id in reminded or svc.is_past(ev, now):
                continue
            if pub < max(floor, (subs[ev.topic] or floor) - timedelta(days=1)) or pub > now:
                continue
            items.append({"type": "new", "at": pub, "event": ev})

    # Balasan admin atas laporan kendala (Bantuan -> Hubungi admin)
    floor = now - timedelta(days=30)
    for t in db.scalars(select(SupportTicket).where(SupportTicket.user_id == user.id, SupportTicket.reply.is_not(None))):
        at = _aware(t.replied_at)
        if at and at >= floor:
            items.append({"type": "support", "at": at, "ticket": t})

    items.sort(key=lambda x: (x["type"] != "reminder", -x["at"].timestamp()))
    items = items[:30]
    unread = sum(1 for it in items if not seen or it["at"] > seen)
    return {"unread": unread, "seen_at": seen,
            "items": [{"type": it["type"], "at": it["at"], "when": it.get("when"),
                       "unread": (not seen or it["at"] > seen),
                       **({"event": to_out(it["event"]).model_dump(mode="json")} if "event" in it else {}),
                       **({"ticket": {"id": it["ticket"].id, "category": it["ticket"].category,
                                      "status": it["ticket"].status, "reply": (it["ticket"].reply or "")[:200]}}
                          if "ticket" in it else {})} for it in items]}


@router.get("/notifications")
def notifications(db: Session = Depends(get_db), user: User = Depends(require_user)):
    return build_notifications(db, user)


@router.post("/notifications/seen", status_code=204)
def mark_seen(db: Session = Depends(get_db), user: User = Depends(require_user)):
    state = db.get(NotificationState, user.id) or NotificationState(user_id=user.id)
    state.seen_at = datetime.now(timezone.utc)
    db.add(state)
    db.commit()
