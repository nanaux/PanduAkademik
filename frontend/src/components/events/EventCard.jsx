import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, MapPin, Users, Wallet, ExternalLink, X, Bookmark, BookmarkCheck, CalendarPlus, Trophy, Clock, Newspaper, Share2, Hourglass } from 'lucide-react';
import { auth, fileUrl, publicUrl } from '../../api/client';
import { googleCalendarUrl, toggleSaved, useSavedIds } from '../../api/saved';
import { useI18n } from '../../i18n';
import { stageLabel } from '../../config/stages';
import { haptic, isNative, nativeShare, openExternal } from '../../native';
import './events.css';

/* Satu info Info Kampus (data EventOut dari backend: when_text & summary sudah sesuai bahasa).
   Poster (foto dari Instagram dsb.) atau, untuk berita/pengumuman teks, potongan isinya.
   variant="compact" untuk gelembung chat & beranda; `featured` + `featuredLabel` menandai item pertama
   ("Paling dekat" untuk acara, "Terbaru" untuk berita). */

const MODES = ['online', 'offline', 'hybrid'];

export function PosterLightbox({ src, alt, onClose }) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return createPortal(
    <div className="event-lightbox" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      <button type="button" className="event-lightbox-close" onClick={onClose} aria-label={t('info.closePoster')} autoFocus>
        <X size={22} />
      </button>
      <img src={src} alt={alt} onClick={e => e.stopPropagation()} />
    </div>,
    document.body,
  );
}

const isInstagram = (url) => /instagram\.com/i.test(url || '');

/* Kunci terjemahan yang tidak ada dikembalikan apa adanya -> pakai cadangan. */
const label = (t, key, fallbackKey) => (t(key) === key ? t(fallbackKey) : t(key));

/* Tandai kata yang dicari (dari halaman Info Kampus) di judul & ringkasan. */
const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function Marked({ text, terms }) {
  if (!text || !terms || !terms.length) return text || null;
  const rx = new RegExp(`(${terms.filter(Boolean).map(escapeRx).join('|')})`, 'gi');
  return text.split(rx).map((part, i) => (i % 2 ? <mark key={i} className="event-mark">{part}</mark> : part));
}

/* Tanggal posting singkat sesuai bahasa: "3 Okt 2026". */
const LOCALE = { id: 'id-ID', en: 'en-GB', zh: 'zh-CN' };
const shortDate = (iso, lang) => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(LOCALE[lang] || 'id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
};

/* variant: "full" (kartu poster besar), "row" (baris ringkas: poster kecil di kiri - untuk prestasi & berita),
   "compact" (chat & beranda). */
/* Hitung mundur pendaftaran: info tahap daftar/lowongan yang ditutup dalam 14 hari. */
const DAY = 86400000;
function deadlineOf(ev) {
  if (!['daftar', 'lowongan'].includes(ev.stage)) return null;
  const end = Date.parse(ev.end_at || ev.start_at || '');
  if (!end) return null;
  const days = Math.ceil((end - Date.now()) / DAY);
  return days >= 0 && days <= 14 ? days : null;
}

async function shareEvent(ev, t) {
  const url = publicUrl(`/info?id=${ev.id}`);
  const text = [ev.title, ev.when_text].filter(Boolean).join(' | ');
  haptic();
  if (await nativeShare({ title: ev.title, text, url })) return;          // APK: menu bagikan Android
  if (navigator.share) {
    try { await navigator.share({ title: ev.title, text, url }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  openExternal(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}\n${t('info.shareVia')}`)}`);
}

/* Linimasa program (mis. Beasiswa BI: Pendaftaran -> Seleksi -> Wawancara -> Pengumuman). */
function Timeline({ program, steps, topic, current }) {
  const { t } = useI18n();
  return (
    <div className="event-timeline" aria-label={t('info.timeline', { program })}>
      <span className="event-timeline-name">{program}</span>
      <ol>
        {steps.map(st => (
          <li key={st.stage} className={`${st.done ? 'is-done' : ''}${st.stage === current ? ' is-here' : ''}`}
              aria-current={st.stage === current ? 'step' : undefined}>
            <span className="event-timeline-dot" aria-hidden="true" />
            <span className="event-timeline-label" title={stageLabel(t, topic, st.stage)}>{t(`stageShort.${st.stage}`)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const EventCard = ({ event, variant = 'full', featured = false, featuredLabel, highlight, timeline, hideTopic = false }) => {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const [thumbFail, setThumbFail] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const savedIds = useSavedIds();
  if (!event) return null;
  const saved = savedIds.has(event.id);
  const loggedIn = auth.isLoggedIn;
  const gcal = googleCalendarUrl(event);
  const onSave = () => { haptic(); toggleSaved(event.id).catch(() => {}); };

  const poster = event.poster_url ? fileUrl(event.poster_url) : null;
  const thumb = event.poster_thumb_url && !thumbFail ? fileUrl(event.poster_thumb_url) : poster;
  const daysLeft = deadlineOf(event);
  const mode = MODES.includes(event.mode) ? event.mode : 'offline';
  const kindLabel = label(t, `kind.${event.kind || 'lainnya'}`, 'kind.lainnya');
  const topicLabel = event.topic ? label(t, `topic.${event.topic}`, 'topic.berita') : null;
  const compact = variant === 'compact' || variant === 'row';
  const isRow = variant === 'row';
  /* Pemenang/juara = prestasi; hasil seleksi beasiswa/rekrutmen = pengumuman biasa. */
  const isResult = event.kind === 'hasil' && !['beasiswa', 'karier'].includes(event.topic);
  /* Satu label jenis saja; topik ditampilkan hanya bila memberi info tambahan. */
  const stage = event.stage;
  const showKind = !isResult && !stage && kindLabel !== topicLabel && (isRow || !topicLabel);
  const posted = shortDate(event.published_at, lang);
  /* Berita/pengumuman tanpa tanggal & tempat: jangan tampilkan "Offline" atau "Tempat belum diumumkan". */
  const isEvent = Boolean(event.start_at || event.location);
  const content = (event.content || '').trim();
  const showText = (!poster || broken) && content;
  const longText = content.length > (compact ? 220 : 420);
  const showTextBlock = showText && !isRow;

  return (
    <article className={`event-card is-${variant}${featured ? ' is-featured' : ''}${isResult ? ' is-result' : ''}${!poster || broken ? ' no-poster' : ''}`}>
      {showTextBlock && (
        <div className={`event-text${expanded ? ' is-open' : ''}`}>
          <p>{expanded || !longText ? content : `${content.slice(0, compact ? 220 : 420).trimEnd()}…`}</p>
          {longText && (
            <button type="button" className="event-more" onClick={() => setExpanded(v => !v)} aria-expanded={expanded}>
              {expanded ? t('info.readLess') : t('info.readMore')}
            </button>
          )}
        </div>
      )}

      {poster && !broken && (
        <button type="button" className="event-poster" onClick={() => setOpen(true)}
                aria-label={t('info.openPoster', { title: event.title })}>
          <img src={thumb} width="600" height="750"
               alt={t('info.posterAlt', { title: event.title })} loading="lazy" decoding="async"
               onError={() => { if (thumb !== poster) setThumbFail(true); else setBroken(true); }} />
        </button>
      )}

      {isRow && (!poster || broken) && (
        <div className="event-thumb-ph" aria-hidden="true">{isResult ? <Trophy size={28} /> : <Newspaper size={28} />}</div>
      )}

      <div className="event-body">
        <div className="event-chips">
          {featured && <span className="event-chip is-nearest">{featuredLabel || t('info.nearest')}</span>}
          {daysLeft !== null && (
            <span className={`event-chip is-deadline${daysLeft <= 3 ? ' is-urgent' : ''}`}>
              <Hourglass size={12} aria-hidden="true" />
              {daysLeft === 0 ? t('info.closesToday') : t('info.closesIn', { n: daysLeft })}
            </span>
          )}
          {isResult && <span className="event-chip is-result"><Trophy size={12} aria-hidden="true" />{t('info.badge.prestasi')}</span>}
          {topicLabel && !hideTopic && <span className={`event-chip is-topic is-${event.topic}`}>{topicLabel}</span>}
          {stage && !(isResult && stage === 'hasil') && (
            <span className={`event-chip is-stage st-${stage}`}>{stageLabel(t, event.topic, stage)}</span>
          )}
          {event.level && <span className={`event-chip is-level lv-${event.level}`}>{t(`level.${event.level}`)}</span>}
          {showKind && <span className="event-chip">{kindLabel}</span>}
          {isEvent && !isResult && <span className={`event-mode is-${mode}`}>{t(`mode.${mode}`)}</span>}
        </div>

        <h3 className="event-title"><Marked text={event.title} terms={highlight} /></h3>

        {timeline && <Timeline {...timeline} topic={event.topic} current={stage} />}

        <ul className="event-facts">
          {event.when_text && (
            <li><CalendarDays size={15} aria-hidden="true" /><span>{event.when_text}</span></li>
          )}
          {isEvent && !isResult && (
            <li><MapPin size={15} aria-hidden="true" /><span>{event.location || t('info.tba')}</span></li>
          )}
          {event.organizer && (
            <li><Users size={15} aria-hidden="true" />
              <span><span className="sr-only">{t('info.organizer')}: </span>{event.organizer}</span></li>
          )}
          {isRow && !event.when_text && posted && (
            <li><Clock size={15} aria-hidden="true" /><span>{t('info.posted', { date: posted })}</span></li>
          )}
          {event.fee && !isRow && (
            <li><Wallet size={15} aria-hidden="true" />
              <span><span className="sr-only">{t('info.fee')}: </span>{event.fee}</span></li>
          )}
        </ul>

        {event.summary && <p className={`event-summary${compact ? ' is-clamped' : ''}`}><Marked text={event.summary} terms={highlight} /></p>}

        {(
          <div className="event-actions">
            {event.registration_url && (
              <a className="event-btn is-primary" href={event.registration_url} target="_blank" rel="noopener noreferrer">
                {t('info.register')} <ExternalLink size={14} aria-hidden="true" />
                <span className="sr-only"> {t('info.newTab')}</span>
              </a>
            )}
            {event.source_url && (
              <a className="event-btn" href={event.source_url} target="_blank" rel="noopener noreferrer">
                {isInstagram(event.source_url) ? (variant === 'full' ? 'Instagram' : t('info.sourceInstagram')) : t('info.source')}
                <ExternalLink size={14} aria-hidden="true" />
                <span className="sr-only"> {t('info.newTab')}</span>
              </a>
            )}
            {gcal && (
              <div className="event-cal">
                <button type="button" className="event-btn is-icon" onClick={() => setCalOpen(v => !v)} aria-expanded={calOpen}
                        title={t('info.addCalendar')} aria-label={t('info.addCalendarAria', { title: event.title })}>
                  <CalendarPlus size={16} aria-hidden="true" /><span className="event-btn-label">{t('info.calendar')}</span>
                </button>
                {calOpen && (
                  <div className="event-cal-menu" role="menu">
                    <a role="menuitem" href={gcal} target="_blank" rel="noopener noreferrer" onClick={() => setCalOpen(false)}>
                      {t('info.googleCalendar')}
                    </a>
                    {!isNative() && (                       /* unduhan berkas tidak didukung WebView APK */
                      <a role="menuitem" href={fileUrl(`/api/events/${event.id}/calendar.ics`)} download onClick={() => setCalOpen(false)}>
                        {t('info.icsFile')}
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
            <button type="button" className="event-btn is-icon event-share" onClick={() => shareEvent(event, t)}
                    title={t('info.share')} aria-label={t('info.shareAria', { title: event.title })}>
              <Share2 size={16} aria-hidden="true" /><span className="event-btn-label">{t('info.share')}</span>
            </button>
            {loggedIn && (
              <button type="button" className={`event-btn is-icon event-save${saved ? ' is-on' : ''}`} onClick={onSave}
                      aria-pressed={saved} title={saved ? t('info.saved') : t('info.save')}
                      aria-label={(saved ? t('info.unsaveAria') : t('info.saveAria')).replace('{title}', event.title)}>
                {saved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
                <span className="event-btn-label">{saved ? t('info.saved') : t('info.save')}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {open && poster && (
        <PosterLightbox src={poster} alt={t('info.posterAlt', { title: event.title })} onClose={() => setOpen(false)} />
      )}
    </article>
  );
};

export default EventCard;
