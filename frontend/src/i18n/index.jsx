/* Pandu i18n - Bahasa Indonesia (default), English, 中文 (简体).

   Pemakaian di komponen:
     const { t, lang } = useI18n();
     t('chat.placeholder')                 -> teks sesuai bahasa aktif
     t('chat.greeting', { name: 'Ilham' }) -> "{name}" diganti nilainya
   Di luar komponen (helper, konstanta yang dibaca saat render): import { t } from '../i18n'.

   Kamus dipecah per bagian aplikasi di ./locales/*.js. Tiap berkas mengekspor
   { id: {...}, en: {...}, zh: {...} } dengan kunci berawalan nama bagiannya
   (mis. "landing.", "chat."). Kunci yang tidak ada di en/zh jatuh ke id, lalu ke kunci itu sendiri. */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import common from './locales/common';
import publicPages from './locales/public';
import chat from './locales/chat';
import account from './locales/account';
import adminDocs from './locales/admin-docs';
import adminSystem from './locales/admin-system';
import events from './locales/events';
import eventsAdmin from './locales/events-admin';

export const LANGS = [
  { code: 'id', label: 'Bahasa Indonesia', short: 'ID', tag: 'id-ID' },
  { code: 'en', label: 'English', short: 'EN', tag: 'en-US' },
  { code: 'zh', label: '中文', short: '中文', tag: 'zh-CN' },
];
const CODES = LANGS.map(l => l.code);
const STORE_KEY = 'pandu_lang';
const EVENT = 'pandu_lang_change';

const DICT = { id: {}, en: {}, zh: {} };
for (const part of [common, publicPages, chat, account, adminDocs, adminSystem, events, eventsAdmin]) {
  for (const code of CODES) Object.assign(DICT[code], part?.[code] || {});
}

function detect() {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (CODES.includes(saved)) return saved;
  } catch { /* ignore */ }
  const nav = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'id';
  const short = nav.toLowerCase().slice(0, 2);
  return short === 'zh' ? 'zh' : short === 'en' ? 'en' : 'id';
}

let current = detect();
if (typeof document !== 'undefined') document.documentElement.lang = current === 'zh' ? 'zh-CN' : current;

export const getLang = () => current;
export const localeTag = (code = current) => (LANGS.find(l => l.code === code) || LANGS[0]).tag;

export function setLang(code) {
  if (!CODES.includes(code) || code === current) return;
  current = code;
  try { localStorage.setItem(STORE_KEY, code); } catch { /* ignore */ }
  document.documentElement.lang = code === 'zh' ? 'zh-CN' : code;
  window.dispatchEvent(new Event(EVENT));
}

/** Teks untuk kunci `key` dalam bahasa aktif. vars: { name: 'Ilham' } mengganti "{name}". */
export function t(key, vars) {
  let s = DICT[current][key] ?? DICT.id[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return s;
}

/** Status dokumen dari backend ("Terverifikasi", "Menunggu Validasi", ...) untuk ditampilkan. */
export const tStatus = (value) => (value ? t(`status.${value}`) : value);

const I18nContext = createContext({ lang: current, t, setLang });

export function I18nProvider({ children }) {
  const [lang, setState] = useState(current);
  useEffect(() => {
    const sync = () => setState(current);
    /* Tab lain / iframe mode demo mengganti bahasa -> ikut. */
    const onStorage = (e) => {
      if (e.key === STORE_KEY && CODES.includes(e.newValue) && e.newValue !== current) {
        current = e.newValue;
        document.documentElement.lang = current === 'zh' ? 'zh-CN' : current;
        sync();
      }
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', onStorage); };
  }, []);
  // `t` baru di setiap pergantian bahasa supaya useMemo/useCallback yang bergantung padanya ikut diperbarui.
  const value = useMemo(() => ({ lang, setLang, t: (k, v) => t(k, v), tStatus: (x) => tStatus(x) }), [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);

/* Topik bersama dokumen resmi & Info Kampus (urutan tampil). */
export const TOPICS = ['akademik', 'maba', 'kkn', 'beasiswa', 'lomba', 'seminar', 'karier', 'berita'];
