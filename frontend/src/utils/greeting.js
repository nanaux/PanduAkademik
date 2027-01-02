import { auth } from '../api/client';
import { t } from '../i18n';

/* "ilham sanusi" -> "Ilham Sanusi". Names typed with their own capitals
   ("Muhammad dI") are left exactly as the user wrote them. */
export function displayName(raw) {
  const name = (raw || '').trim().replace(/\s+/g, ' ');
  if (!name) return '';
  return name === name.toLowerCase() || name === name.toUpperCase()
    ? name.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase())
    : name;
}

/* "Selamat Datang, Ilham Sanusi" - falls back to the app name when the
   visitor isn't signed in or the account has no name yet. */
export function welcomeText(user = auth.user) {
  const name = displayName(user?.name);
  return name ? t('greeting.welcome', { name }) : t('greeting.welcomeApp');
}
