/* Integrasi HP (APK Capacitor) & mode offline.
   Semua plugin dipanggil lewat window.Capacitor (tanpa import), jadi versi web tetap jalan tanpa paket native.
   Plugin yang dipasang saat build APK (lihat .github/workflows/android-apk.yml & MOBILE.md):
     @capacitor/app, local-notifications, share, browser, haptics, status-bar, splash-screen
   - service worker (public/sw.js) supaya Pandu tetap terbuka tanpa sinyal,
   - tombol Back Android, tautan pandu://... (deep link), status bar mengikuti tema,
   - pengingat info yang disimpan sebagai notifikasi HP terjadwal (tetap muncul walau aplikasi ditutup),
   - bagikan & buka tautan lewat menu/browser bawaan HP, getaran halus. */
import { useSyncExternalStore } from 'react';

export const isNative = () => Boolean(window.Capacitor?.isNativePlatform?.());
const plugin = (name) => {
  if (!isNative()) return null;
  const C = window.Capacitor;
  try { return C.Plugins?.[name] || C.registerPlugin?.(name) || null; } catch { return null; }
};

/* ---------- Service worker (web & APK) ---------- */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const ok = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!ok) return;
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}

/* ---------- Tombol Back & deep link ---------- */
export function setupBackButton(navigate) {
  const App = plugin('App');
  if (!App?.addListener) return () => {};
  const subs = [
    App.addListener('backButton', ({ canGoBack }) => {
      const home = ['/', '/dashboard', '/admin/dashboard'].includes(location.pathname);
      // Lightbox / panel terbuka -> tutup dulu (komponen mendengarkan Escape).
      const overlay = document.querySelector('.event-lightbox, .notif-panel, [role="dialog"][aria-modal="true"]');
      if (overlay) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
      if (!home && (canGoBack || window.history.length > 1)) navigate(-1);
      else App.exitApp();
    }),
    // pandu://info?id=12  atau  https://<alamat-pandu>/info?id=12  -> buka di dalam aplikasi
    App.addListener('appUrlOpen', ({ url }) => {
      try {
        const u = new URL(url.replace(/^pandu:\/\//, 'https://pandu.app/'));
        navigate(u.pathname + u.search);
      } catch { /* tautan tidak dikenal */ }
    }),
  ];
  return () => subs.forEach(s => Promise.resolve(s).then(x => x?.remove?.()));
}

/* ---------- Tautan keluar & bagikan ---------- */
export function openExternal(url) {
  // WhatsApp di APK: serahkan ke Android (intent) supaya langsung membuka aplikasi WhatsApp,
  // bukan halaman wa.me di browser dalam aplikasi.
  if (isNative() && /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(url)) { window.location.href = url; return Promise.resolve(); }
  const Browser = plugin('Browser');
  if (Browser?.open) return Browser.open({ url }).catch(() => window.open(url, '_blank', 'noopener'));
  window.open(url, '_blank', 'noopener');
  return Promise.resolve();
}

/* Di APK, tautan http(s) keluar (Instagram, pendaftaran, Google Calendar, WhatsApp) dibuka di browser HP. */
export function setupExternalLinks() {
  if (!isNative()) return;
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (!/^https?:\/\//i.test(href) || new URL(href).origin === location.origin) return;
    e.preventDefault();
    openExternal(href);
  }, true);
}

export async function nativeShare({ title, text, url }) {
  const Share = plugin('Share');
  if (Share?.share) {
    try { await Share.share({ title, text, url, dialogTitle: title }); return true; } catch { return true; }
  }
  return false;
}

export function haptic(style = 'LIGHT') {
  const H = plugin('Haptics');
  if (H?.impact) H.impact({ style }).catch(() => {});
  else if (navigator.vibrate) { try { navigator.vibrate(10); } catch { /* ignore */ } }
}

/* ---------- Status bar & splash bawaan ---------- */
export function setupNativeChrome() {
  if (!isNative()) return;
  document.documentElement.classList.add('is-native');
  const SB = plugin('StatusBar');
  const apply = () => {
    const dark = document.documentElement.dataset.theme === 'dark'
      || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    SB?.setStyle?.({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
    SB?.setBackgroundColor?.({ color: dark ? '#0F1B2B' : '#F5F8FC' }).catch(() => {});
  };
  apply();
  new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  plugin('SplashScreen')?.hide?.().catch(() => {});      // splash HTML Pandu mengambil alih
}

/* ---------- Pengingat terjadwal (notifikasi lokal HP) ---------- */
const NOTIF_PREFIX = 900000;                                   // id notifikasi: 900000 + id info * 2 (+1)
const at = (iso, days, hour) => {
  const d = new Date(iso);
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d;
};

export const localRemindersSupported = () => Boolean(plugin('LocalNotifications'));

export async function localReminderPermission(ask = false) {
  const LN = plugin('LocalNotifications');
  if (!LN) return 'unsupported';
  try {
    const cur = await LN.checkPermissions();
    if (cur.display === 'granted' || !ask) return cur.display;
    return (await LN.requestPermissions()).display;
  } catch { return 'denied'; }
}

/* Jadwalkan H-1 (pukul 09.00) dan hari-H (pukul 07.00) untuk tiap info tersimpan yang bertanggal.
   Dipanggil ulang setiap daftar simpanan berubah; jadwal lama Pandu dihapus dulu. */
export async function syncLocalReminders(events, labels) {
  const LN = plugin('LocalNotifications');
  if (!LN || (await localReminderPermission(false)) !== 'granted') return 0;
  try {
    const pending = await LN.getPending();
    const old = (pending.notifications || []).filter(n => n.id >= NOTIF_PREFIX).map(n => ({ id: n.id }));
    if (old.length) await LN.cancel({ notifications: old });
    const now = Date.now();
    const list = [];
    (events || []).forEach(ev => {
      if (!ev.start_at) return;
      [[1, 9, labels.tomorrow, 0], [0, 7, labels.today, 1]].forEach(([days, hour, title, k]) => {
        const when = at(ev.start_at, days, hour);
        if (when.getTime() > now + 60000) {
          list.push({ id: NOTIF_PREFIX + ev.id * 2 + k, title, body: ev.title, schedule: { at: when, allowWhileIdle: true },
                      extra: { url: `/info?id=${ev.id}` } });
        }
      });
    });
    if (list.length) await LN.schedule({ notifications: list.slice(0, 60) });
    return list.length;
  } catch { return 0; }
}

/* Ketuk notifikasi -> buka info terkait. */
export function setupNotificationTap(navigate) {
  const LN = plugin('LocalNotifications');
  if (!LN?.addListener) return () => {};
  const sub = LN.addListener('localNotificationActionPerformed', ({ notification }) => {
    const url = notification?.extra?.url;
    if (url) navigate(url);
  });
  return () => { Promise.resolve(sub).then(s => s?.remove?.()); };
}

/* ---------- Status jaringan ---------- */
const subscribe = (cb) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb); };
};
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
