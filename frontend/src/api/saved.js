import { useSyncExternalStore } from 'react';
import { api, auth } from './client';

/* Daftar id info yang disimpan pengguna (favorit), dibagi ke semua kartu tanpa memuat ulang. */
let ids = new Set();
let loaded = false;
let loading = null;
const subs = new Set();
const emit = () => { ids = new Set(ids); subs.forEach(f => f()); };

export function loadSaved(force = false) {
  if (!auth.isLoggedIn) { ids = new Set(); loaded = false; emit(); return Promise.resolve(); }
  if ((loaded && !force) || loading) return loading || Promise.resolve();
  loading = api('/api/me/saved/ids')
    .then(rows => { ids = new Set(rows || []); loaded = true; emit(); })
    .catch(() => {})
    .finally(() => { loading = null; });
  return loading;
}

export async function toggleSaved(eventId) {
  const was = ids.has(eventId);
  was ? ids.delete(eventId) : ids.add(eventId);
  emit();                                           // langsung berubah di layar
  try {
    await api(`/api/me/saved/${eventId}`, { method: was ? 'DELETE' : 'POST' });
  } catch (e) {
    was ? ids.add(eventId) : ids.delete(eventId);   // gagal -> kembalikan
    emit();
    throw e;
  }
  window.dispatchEvent(new Event('pandu_saved_update'));
  return !was;
}

export function useSavedIds() {
  return useSyncExternalStore(f => { subs.add(f); loadSaved(); return () => subs.delete(f); }, () => ids, () => ids);
}

/* ---- Kalender ---- */
const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const ymd = (s) => (s || '').replace(/-/g, '');

export function googleCalendarUrl(ev, extra = '') {
  if (!ev.start_at) return null;
  let dates;
  if (ev.all_day) {
    const end = new Date(`${ev.end_date || ev.start_date}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    dates = `${ymd(ev.start_date)}/${end.toISOString().slice(0, 10).replace(/-/g, '')}`;
  } else {
    const s = new Date(ev.start_at);
    const e = ev.end_at ? new Date(ev.end_at) : new Date(s.getTime() + 2 * 3600 * 1000);
    dates = `${fmt(s)}/${fmt(e)}`;
  }
  const details = [ev.summary, ev.registration_url, ev.source_url, extra].filter(Boolean).join('\n\n');
  const q = new URLSearchParams({ action: 'TEMPLATE', text: ev.title || 'Info Kampus', dates, details });
  if (ev.location) q.set('location', ev.location);
  return `https://calendar.google.com/calendar/render?${q}`;
}
