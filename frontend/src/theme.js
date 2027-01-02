/* Tema tampilan: 'light' | 'dark' | 'system' (ikuti perangkat).
   index.html sudah memasang data-theme sebelum React dimuat (tanpa kedipan putih);
   modul ini mengurus pergantian, pilihan tersimpan, dan perubahan tema perangkat. */
import { useEffect, useState } from 'react';

const KEY = 'pandu_theme';
const EVENT = 'pandu_theme_change';
const PREFS = ['light', 'dark', 'system'];
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function getThemePref() {
  try { const v = localStorage.getItem(KEY); if (PREFS.includes(v)) return v; } catch { /* ignore */ }
  return 'system';
}

export const resolveTheme = (pref = getThemePref()) => (pref === 'system' ? (media?.matches ? 'dark' : 'light') : pref);

export function applyTheme(pref = getThemePref()) {
  const theme = resolveTheme(pref);
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B1320' : '#123B66');
  return theme;
}

export function setThemePref(pref) {
  if (!PREFS.includes(pref)) return;
  try { localStorage.setItem(KEY, pref); } catch { /* ignore */ }
  applyTheme(pref);
  window.dispatchEvent(new Event(EVENT));
}

/* Dipanggil sekali di main.jsx: ikut perubahan tema perangkat & tab lain / iframe mode demo. */
export function initTheme() {
  applyTheme();
  media?.addEventListener?.('change', () => { if (getThemePref() === 'system') { applyTheme(); window.dispatchEvent(new Event(EVENT)); } });
  window.addEventListener('storage', e => { if (e.key === KEY) { applyTheme(); window.dispatchEvent(new Event(EVENT)); } });
}

export function useTheme() {
  const [state, setState] = useState(() => ({ pref: getThemePref(), theme: resolveTheme() }));
  useEffect(() => {
    const sync = () => setState({ pref: getThemePref(), theme: resolveTheme() });
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return { ...state, setPref: setThemePref };
}
