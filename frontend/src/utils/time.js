/**
 * The backend stores UTC. On SQLite the timezone is dropped on the way out,
 * so "2026-10-20T02:22:00" arrives without a "Z" - read that as UTC, not as
 * local time, or every timestamp shifts by the WIB offset.
 */
export function parseServerDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const s = String(value);
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(s);
  const d = new Date(hasZone || isDateOnly ? s : `${s}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

import { t, getLang, localeTag } from '../i18n';

/* Indonesian writes 09.22; English and Chinese keep 09:22. */
const hm = d => {
  const s = d.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit', hour12: false });
  return getLang() === 'id' ? s.replace(':', '.') : s;
};

/** "12 Okt 2026" / "Oct 12, 2026" / "2026年10月12日" */
export const formatDate = (value, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  const d = parseServerDate(value);
  return d ? d.toLocaleDateString(localeTag(), opts) : null;
};

/** "Hari ini, 09.22" · "Kemarin, 16.10" · "3 hari lalu" · "12 Okt 2026" */
export function formatWhen(value, now = new Date()) {
  const d = parseServerDate(value);
  if (!d) return '-';
  const startOf = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (days <= 0) return t('time.today', { time: hm(d) });
  if (days === 1) return t('time.yesterday', { time: hm(d) });
  if (days < 7) return t('time.daysAgo', { n: days });
  return d.toLocaleDateString(localeTag(), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Whole days from today until a date-only value; negative once it has passed. */
export function daysUntil(value, now = new Date()) {
  const d = parseServerDate(value);
  if (!d) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((target - today) / 86400000);
}
