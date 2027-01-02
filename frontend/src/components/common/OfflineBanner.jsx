import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { api, auth } from '../../api/client';
import { useI18n } from '../../i18n';
import { setupBackButton, setupNotificationTap, syncLocalReminders, useOnline } from '../../native';
import './offline-banner.css';

/* Spanduk kecil saat sinyal hilang + jembatan HP: tombol Back, deep link, ketuk notifikasi,
   dan jadwal pengingat lokal untuk info yang disimpan (APK). */
export default function OfflineBanner() {
  const { t, lang } = useI18n();
  const online = useOnline();
  const navigate = useNavigate();
  useEffect(() => setupBackButton(navigate), [navigate]);
  useEffect(() => setupNotificationTap(navigate), [navigate]);
  useEffect(() => {
    const sync = () => {
      if (!auth.isLoggedIn) return;
      api('/api/me/saved').then(rows => syncLocalReminders(rows, {
        tomorrow: t('notif.reminder.tomorrow'), today: t('notif.reminder.today'),
      })).catch(() => {});
    };
    sync();
    window.addEventListener('pandu_saved_update', sync);
    window.addEventListener('pandu_reminders_on', sync);
    return () => { window.removeEventListener('pandu_saved_update', sync); window.removeEventListener('pandu_reminders_on', sync); };
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  if (online) return null;
  return (
    <div className="offline-banner" role="status">
      <WifiOff size={16} aria-hidden="true" />
      <span>{t('offline.banner')}</span>
    </div>
  );
}
