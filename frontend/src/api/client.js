import { t, getLang, localeTag } from '../i18n';
// Penghubung frontend <-> backend Pandu (FastAPI).
// Dev: Vite meneruskan /api ke http://localhost:8000 (lihat vite.config.js).
// Produksi: set VITE_API_URL di .env frontend bila backend beda domain.
const BASE = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'pandu_token';

export const auth = {
  get token() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem('pandu_user', JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('pandu_user');
    // Data pribadi yang disimpan untuk mode offline ikut dihapus saat keluar.
    try { if (typeof caches !== 'undefined') caches.delete('pandu-api'); } catch { /* ignore */ }
  },
  get user() {
    try { return JSON.parse(localStorage.getItem('pandu_user')); } catch { return null; }
  },
  get isAdmin() {
    const role = this.user?.role;
    return Boolean(this.token) && (
      role === 'admin' ||
      role === 'super_admin' ||
      (typeof role === 'string' && role.startsWith('admin_'))
    );
  },
  get isLoggedIn() {
    return Boolean(this.token);
  },
};

/** "/login?next=/assistant%3Fq%3D..." - come back to where you were after signing in. */
export const loginUrl = (next, mode) => {
  const params = new URLSearchParams();
  if (mode) params.set('mode', mode);
  if (next && next !== '/login') params.set('next', next);
  const q = params.toString();
  return q ? `/login?${q}` : '/login';
};

export async function api(path, { method = 'GET', body, form } = {}) {
  /* Backend memakai bahasa ini untuk jawaban AI & pesan penolakan. */
  const headers = { 'Accept-Language': getLang() };
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  let payload;
  if (form) payload = form;                      // FormData (upload file)
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: payload });
  } catch {
    throw new Error(t('common.networkError'));
  }
  if (res.status === 401 && auth.token) {
    /* Session expired: sign out and come back here after logging in again. */
    auth.clear();
    if (!location.pathname.startsWith('/login')) {
      location.href = loginUrl(location.pathname + location.search);
    }
  }
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try { const j = await res.json(); msg = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail); } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

export const fileUrl = (path) => (path ? BASE + path : null);
/* Alamat publik Pandu untuk tautan yang dibagikan (di APK, location.origin = https://localhost). */
export const publicUrl = (path) => {
  const root = import.meta.env.VITE_PUBLIC_URL || BASE
    || (typeof location !== 'undefined' && !/^https?:\/\/localhost$/.test(location.origin) ? location.origin : '');
  return (root || (typeof location !== 'undefined' ? location.origin : '')) + path;
};

// Ubah format backend (snake_case) -> format yang dipakai komponen (camelCase)
export const mapCitation = (c) => ({
  documentId: c.document_id,
  documentName: c.document_name,
  version: c.version,
  status: c.status,
  section: c.section || '-',
  page: c.page,
  quote: c.quote,
  fileUrl: fileUrl(c.file_url),
  fileType: c.file_type || 'pdf',
  private: Boolean(c.private),
});

/** A student's own uploaded PDF, opened in a new tab (token in the query
    because a plain tab can't send an Authorization header). */
export const privateFileUrl = (docId, page) =>
  `${BASE}/api/my-documents/${docId}/file?token=${encodeURIComponent(auth.token || '')}${page ? `#page=${page}` : ''}`;

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(localeTag(), { day: 'numeric', month: 'short', year: 'numeric' }) : null);

export const mapDocument = (d) => ({
  id: String(d.id),
  name: d.name,
  category: d.category,
  topic: d.topic || 'akademik',
  docNumber: d.doc_number,
  version: d.version,
  year: d.year || '-',
  origin: d.origin,
  description: d.description,
  docType: d.doc_type,
  status: d.status,
  statusNote: d.status_note,
  validFrom: d.valid_from,
  validUntilRaw: d.valid_until,
  /* Getter: teks tanggal mengikuti bahasa yang aktif saat ditampilkan. */
  get validUntil() { return fmtDate(d.valid_until) || t('common.untilRevoked'); },
  get validity() {
    return d.valid_until ? t('common.validUntil', { date: fmtDate(d.valid_until) }) : t('common.validUntilRevoked');
  },
  pages: d.pages || 0,
  chunkCount: d.chunk_count,
  ingestStatus: d.ingest_status,
  ingestError: d.ingest_error,
  usable: d.usable,
  fileUrl: fileUrl(d.file_url),
  fileType: d.file_type || 'pdf',
  uploaderId: d.created_by || d.uploader_id,
  uploaderName: d.uploader_name || d.created_by_name || (d.uploader && d.uploader.name) || 'Admin Akademik',
  createdAt: d.created_at,
  get created() { return fmtDate(d.created_at); },
  get updated() { return fmtDate(d.updated_at); },
});
