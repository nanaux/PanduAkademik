import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, Check, Settings2, X } from 'lucide-react';
import { api, auth } from '../../api/client';
import { TOPICS, useI18n } from '../../i18n';
import { localReminderPermission, localRemindersSupported } from '../../native';
import './notifications.css';

const POLL_MS = 2 * 60 * 1000;
const NOTIFIED_KEY = 'pandu_notified_ids';

/* Lonceng notifikasi mahasiswa: pengingat info yang disimpan (H-1 / hari-H) dan info baru dari topik
   yang dilanggan. Selama Pandu terbuka, pengingat baru juga muncul sebagai notifikasi browser/HP
   (bila diizinkan). */
export default function NotificationBell() {
  const { t, lang } = useI18n();
  // Item notifikasi: pengingat/info baru (event) atau balasan admin atas laporan (ticket).
  const keyOf = (it) => `${it.type}-${it.event?.id ?? it.ticket?.id}`;
  const titleOf = (it) => (it.type === 'reminder' ? t(`notif.reminder.${it.when}`)
    : it.type === 'support' ? t('notif.supportReply') : t('notif.newTitle'));
  const bodyOf = (it) => (it.type === 'support' ? it.ticket?.reply : it.event?.title) || '';
  const [data, setData] = useState({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  const [showSubs, setShowSubs] = useState(false);
  const [subs, setSubs] = useState([]);
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  // APK: pengingat dijadwalkan di HP (muncul walau aplikasi ditutup)
  const [nativePerm, setNativePerm] = useState(localRemindersSupported() ? 'prompt' : 'unsupported');
  useEffect(() => { if (localRemindersSupported()) localReminderPermission(false).then(setNativePerm); }, []);
  const askNative = () => localReminderPermission(true).then(p => {
    setNativePerm(p);
    if (p === 'granted') window.dispatchEvent(new Event('pandu_reminders_on'));
  });
  const boxRef = useRef(null);

  function notifyBrowser(d) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    let done = [];
    try { done = JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '[]'); } catch { /* ignore */ }
    const fresh = (d.items || []).filter(it => it.unread && !done.includes(keyOf(it))).slice(0, 3);
    fresh.forEach(it => {
      try {
        new Notification(titleOf(it), { body: bodyOf(it), icon: '/icons/icon-192.png', tag: `pandu-${keyOf(it)}` });
      } catch { /* sebagian HP hanya mengizinkan lewat service worker */ }
      done.push(keyOf(it));
    });
    try { localStorage.setItem(NOTIFIED_KEY, JSON.stringify(done.slice(-200))); } catch { /* ignore */ }
  }

  const load = () => {
    if (!auth.isLoggedIn) return;
    api('/api/me/notifications').then(d => { setData(d); notifyBrowser(d); }).catch(() => {});
  };
  useEffect(() => {
    load();
    const id = setInterval(load, POLL_MS);
    const again = () => load();
    window.addEventListener('pandu_saved_update', again);
    return () => { clearInterval(id); window.removeEventListener('pandu_saved_update', again); };
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      api('/api/me/subscriptions').then(r => setSubs(r.topics || [])).catch(() => {});
      if (data.unread) {
        api('/api/me/notifications/seen', { method: 'POST' })
          .then(() => setData(d => ({ ...d, unread: 0 }))).catch(() => {});
      }
    }
  };

  const toggleSub = (tp) => {
    const next = subs.includes(tp) ? subs.filter(x => x !== tp) : [...subs, tp];
    setSubs(next);
    api('/api/me/subscriptions', { method: 'PUT', body: { topics: next } }).then(load).catch(() => {});
  };

  const askPermission = () => {
    if (typeof Notification === 'undefined') return;
    Notification.requestPermission().then(p => { setPerm(p); if (p === 'granted') load(); });
  };

  if (!auth.isLoggedIn) return null;
  const Icon = data.unread ? BellRing : Bell;
  return (
    <div className="notif" ref={boxRef}>
      <button type="button" className={`notif-btn${data.unread ? ' has-unread' : ''}`} onClick={toggle}
              aria-expanded={open} aria-haspopup="dialog"
              aria-label={data.unread ? t('notif.ariaUnread', { n: data.unread }) : t('notif.aria')}>
        <Icon size={20} aria-hidden="true" />
        {data.unread > 0 && <span className="notif-badge tabular">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>
      {open && (
        <div className="notif-panel" role="dialog" aria-label={t('notif.title')}>
          <div className="notif-head">
            <strong>{t('notif.title')}</strong>
            <div className="notif-head-actions">
              <button type="button" onClick={() => setShowSubs(v => !v)} aria-pressed={showSubs} title={t('notif.subsTitle')}
                      aria-label={t('notif.subsTitle')}><Settings2 size={16} /></button>
              <button type="button" onClick={() => setOpen(false)} aria-label={t('notif.close')}><X size={16} /></button>
            </div>
          </div>

          {showSubs && (
            <div className="notif-subs">
              <p>{t('notif.subsHint')}</p>
              <div className="notif-subs-chips">
                {TOPICS.map(tp => (
                  <button key={tp} type="button" className={`notif-chip${subs.includes(tp) ? ' is-on' : ''}`}
                          aria-pressed={subs.includes(tp)} onClick={() => toggleSub(tp)}>
                    {subs.includes(tp) && <Check size={13} aria-hidden="true" />} {t(`topic.${tp}`)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {nativePerm !== 'unsupported' ? (
            nativePerm !== 'granted' && (
              <button type="button" className="notif-perm" onClick={askNative}>{t('notif.enablePhone')}</button>
            )
          ) : perm === 'default' && (
            <button type="button" className="notif-perm" onClick={askPermission}>{t('notif.enableBrowser')}</button>
          )}
          {nativePerm === 'granted' && <p className="notif-native-on">{t('notif.phoneOn')}</p>}

          {data.items.length === 0 ? (
            <div className="notif-empty">
              <p>{t('notif.empty')}</p>
              <small>{t('notif.emptyHint')}</small>
            </div>
          ) : (
            <ul className="notif-list">
              {data.items.map(it => (
                <li key={keyOf(it)} className={it.unread ? 'is-unread' : ''}>
                  {it.type === 'support' ? (
                    <Link to="/help#laporan" onClick={() => setOpen(false)}>
                      <span className="notif-kind is-support">{t('notif.supportReply')}</span>
                      <span className="notif-title">{it.ticket?.reply}</span>
                    </Link>
                  ) : (
                    <Link to={`/info?id=${it.event.id}`} onClick={() => setOpen(false)}>
                      <span className={`notif-kind is-${it.type}`}>
                        {it.type === 'reminder' ? t(`notif.reminder.${it.when}`) : t('notif.newIn', { topic: t(`topic.${it.event.topic}`) })}
                      </span>
                      <span className="notif-title">{it.event.title}</span>
                      {it.event.when_text && <span className="notif-when">{it.event.when_text}</span>}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
          <Link className="notif-foot" to="/info?tab=saved" onClick={() => setOpen(false)}>{t('notif.seeSaved')}</Link>
        </div>
      )}
    </div>
  );
}
