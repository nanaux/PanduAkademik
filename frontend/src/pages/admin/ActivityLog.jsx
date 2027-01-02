import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ClipboardList,
  Search,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  FileText,
  Megaphone,
  HelpCircle,
  Shield,
  UserCheck,
  Eye,
  X,
  Clock,
  Trash2,
  Users,
} from 'lucide-react';
import { api, auth } from '../../api/client';
import { parseServerDate } from '../../utils/time';
import '../../components/layout/AdminTable.css';
import './activity-log.css';

const PAGE_SIZE = 50;
const MIN_DELETE_DAYS = 7;    // log yang lebih baru dari ini dilindungi (sama dengan aturan di server)
const DAY_MS = 86400000;
const RANGE_OPTIONS = [
  { days: 30, label: '1 bulan (30 hari)' },
  { days: 60, label: '2 bulan (60 hari)' },
  { days: 90, label: '3 bulan (90 hari)' },
  { days: 180, label: '6 bulan (180 hari)' },
  { days: 365, label: '1 tahun (365 hari)' },
];

const getRelativeTime = (d, now = new Date()) => {
  if (!d) return '';
  const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diffSec < 45) return 'Baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  const diffDays = Math.floor(diffSec / 86400);
  if (diffDays === 1) return 'Kemarin';
  if (diffDays < 7) return `${diffDays} hari lalu`;
  return '';
};

/* Nama aksi dari backend -> label, warna lencana, ikon, dan kelompok filter. */
const ACTIONS = {
  LOGIN: { label: 'Login Admin', cls: 'auth', icon: Shield, group: 'auth' },
  UPLOAD_DOKUMEN: { label: 'Unggah Dokumen', cls: 'upload', icon: FileText, group: 'dokumen' },
  UPLOAD_DOKUMEN_BATCH: { label: 'Unggah Dokumen (Banyak)', cls: 'upload', icon: FileText, group: 'dokumen' },
  UPDATE_DOKUMEN: { label: 'Perbarui Dokumen', cls: 'upload', icon: FileText, group: 'dokumen' },
  VERIFIKASI_DOKUMEN: { label: 'Verifikasi Dokumen', cls: 'verify', icon: CheckCircle2, group: 'dokumen' },
  UBAH_STATUS_DOKUMEN: { label: 'Ubah Status Dokumen', cls: 'revoke', icon: AlertCircle, group: 'dokumen' },
  HAPUS_DOKUMEN: { label: 'Hapus Dokumen', cls: 'revoke', icon: Trash2, group: 'dokumen' },
  BUAT_EVENT: { label: 'Buat Info Kampus', cls: 'info', icon: Megaphone, group: 'info' },
  TERBITKAN_EVENT: { label: 'Terbitkan Info Kampus', cls: 'info', icon: Megaphone, group: 'info' },
  ARSIPKAN_EVENT: { label: 'Arsipkan Info Kampus', cls: 'info', icon: Megaphone, group: 'info' },
  HAPUS_EVENT: { label: 'Hapus Info Kampus', cls: 'revoke', icon: Trash2, group: 'info' },
  TAMBAH_FAQ: { label: 'Tambah FAQ', cls: 'faq', icon: HelpCircle, group: 'faq' },
  UBAH_FAQ: { label: 'Ubah FAQ', cls: 'faq', icon: HelpCircle, group: 'faq' },
  HAPUS_FAQ: { label: 'Hapus FAQ', cls: 'revoke', icon: Trash2, group: 'faq' },
  TAMBAH_ADMIN: { label: 'Tambah Akun Admin', cls: 'eval', icon: UserCheck, group: 'akun' },
  UBAH_ADMIN: { label: 'Ubah Akun Admin', cls: 'eval', icon: UserCheck, group: 'akun' },
  RESET_SANDI_ADMIN: { label: 'Reset Sandi Admin', cls: 'eval', icon: UserCheck, group: 'akun' },
  HAPUS_ADMIN: { label: 'Hapus Akun Admin', cls: 'revoke', icon: Trash2, group: 'akun' },
  BERSIHKAN_LOG: { label: 'Bersihkan Log', cls: 'revoke', icon: Trash2, group: 'log' },
};
const actionInfo = (type = '') => ACTIONS[type.toUpperCase()] || {
  label: type.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()) || 'Aktivitas',
  cls: 'auth', icon: Shield, group: 'lainnya',
};

const GROUP_OPTIONS = [
  { value: 'Semua', label: 'Semua Aksi' },
  { value: 'dokumen', label: 'Dokumen' },
  { value: 'info', label: 'Info Kampus' },
  { value: 'faq', label: 'FAQ' },
  { value: 'akun', label: 'Akun Admin' },
  { value: 'auth', label: 'Login' },
  { value: 'log', label: 'Pembersihan Log' },
];

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Administrator',
  admin_akademik: 'Admin Akademik',
  admin_kemahasiswaan: 'Admin Kemahasiswaan',
  admin_penjamin_mutu: 'Admin Penjamin Mutu',
  admin_auditor: 'Admin Auditor',
};

const mapBackendLog = (l) => {
  let timestamp = l.created_at || new Date().toISOString();
  if (typeof timestamp === 'string' && !/([zZ]|[+-]\d{2}:?\d{2})$/.test(timestamp)) {
    timestamp = timestamp.replace(' ', 'T') + 'Z';
  }
  const actionType = l.action || 'SYSTEM';
  const info = actionInfo(actionType);
  return {
    id: l.id,
    timestamp,
    admin_name: l.user_name || l.user_email || 'Akun admin dihapus',
    admin_role: l.user_role ? (ROLE_LABELS[l.user_role] || 'Admin') : (l.user_id ? 'Admin' : 'Akun sudah dihapus'),
    action_type: actionType,
    action_label: info.label,
    entity_name: l.entity_id ? `${(l.entity_type || 'Sistem').toUpperCase()} #${l.entity_id}` : (l.entity_type || 'Sistem Pandu'),
    entity_type: l.entity_type || 'Sistem',
    details: l.details || 'Aktivitas terekam dalam log audit sistem.',
  };
};

const AVATAR_HUES = ['#2F7FD1', '#12A594', '#E9A23B', '#E5546B', '#7C5CE0', '#18A66B', '#1FA2D9'];
const avatarColor = (name = '') => {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_HUES[h % AVATAR_HUES.length];
};
const actionClass = (type = '') => actionInfo(type).cls;

const ActivityLog = () => {
  const canPurge = ['super_admin', 'admin'].includes(auth.user?.role);
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [notice, setNotice] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('Semua');
  const [adminFilter, setAdminFilter] = useState('Semua');
  const [selectedLog, setSelectedLog] = useState(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purgeDays, setPurgeDays] = useState(60);
  const [purgePreview, setPurgePreview] = useState(null);
  const [oldestLog, setOldestLog] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [confirmSelected, setConfirmSelected] = useState(false);
  const [purging, setPurging] = useState(false);

  // manual = tombol Segarkan ditekan: beri umpan balik; polling otomatis berjalan senyap.
  const fetchLogs = useCallback(async (manual = false) => {
    setLoading(true);
    const started = Date.now();
    try {
      const [rows, count] = await Promise.all([
        api('/api/admin/activity-logs?limit=200'),
        api('/api/admin/activity-logs/count').catch(() => null),
      ]);
      setLogs(Array.isArray(rows) ? rows.map(mapBackendLog) : []);
      setTotal(count?.total ?? (Array.isArray(rows) ? rows.length : 0));
      setLoadError('');
      setLastUpdated(new Date());
      if (manual) setNotice({ tone: 'success', text: 'Log aktivitas diperbarui.' });
    } catch (err) {
      setLoadError(err?.message || 'Tidak dapat terhubung ke server.');
      if (manual) setNotice({ tone: 'error', text: 'Gagal memperbarui log. Periksa koneksi lalu coba lagi.' });
    } finally {
      // Putaran ikon minimal 0,5 detik supaya terlihat bahwa tombol bekerja.
      const wait = manual ? Math.max(0, 500 - (Date.now() - started)) : 0;
      setTimeout(() => setLoading(false), wait);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(() => fetchLogs(), 15000);
    return () => clearInterval(interval);
  }, [fetchLogs]);

  useEffect(() => {
    if (!purgeOpen) return undefined;
    let alive = true;
    api(`/api/admin/activity-logs/count?older_than_days=${purgeDays}`)
      .then((r) => { if (alive) { setPurgePreview(r.matching ?? 0); setOldestLog(r.oldest || null); } })
      .catch(() => { if (alive) setPurgePreview(null); });
    return () => { alive = false; setPurgePreview(null); };
  }, [purgeOpen, purgeDays]);

  useEffect(() => {
    if (!selectedLog && !purgeOpen && !confirmSelected) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !purging) { setSelectedLog(null); setPurgeOpen(false); setConfirmSelected(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedLog, purgeOpen, confirmSelected, purging]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(t);
  }, [notice]);

  const adminNames = useMemo(() => Array.from(new Set(logs.map((l) => l.admin_name))).sort(), [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      const matchSearch = !q
        || log.admin_name.toLowerCase().includes(q)
        || log.entity_name.toLowerCase().includes(q)
        || log.action_label.toLowerCase().includes(q)
        || log.details.toLowerCase().includes(q);
      const matchAction = actionFilter === 'Semua' || actionInfo(log.action_type).group === actionFilter;
      const matchAdmin = adminFilter === 'Semua' || log.admin_name === adminFilter;
      return matchSearch && matchAction && matchAdmin;
    });
  }, [logs, searchQuery, actionFilter, adminFilter]);

  const shownLogs = filteredLogs.slice(0, visibleCount);
  const hasFilters = searchQuery !== '' || actionFilter !== 'Semua' || adminFilter !== 'Semua';
  const resetFilters = () => { setSearchQuery(''); setActionFilter('Semua'); setAdminFilter('Semua'); setVisibleCount(PAGE_SIZE); };

  const doPurge = async () => {
    setPurging(true);
    try {
      const res = await api(`/api/admin/activity-logs?older_than_days=${purgeDays}`, { method: 'DELETE' });
      setPurgeOpen(false);
      setNotice({
        tone: 'success',
        text: res.deleted > 0 ? `${res.deleted} log yang lebih tua dari ${purgeDays} hari dihapus.` : `Tidak ada log yang lebih tua dari ${purgeDays} hari.`,
      });
      fetchLogs();
    } catch (err) {
      setNotice({ tone: 'error', text: err?.message || 'Gagal membersihkan log.' });
      setPurgeOpen(false);
    } finally {
      setPurging(false);
    }
  };

  const isDeletable = (log) => {
    const d = parseServerDate(log.timestamp);
    return Boolean(d) && !isNaN(d.getTime()) && Date.now() - d.getTime() > MIN_DELETE_DAYS * DAY_MS;
  };
  const deletableShown = shownLogs.filter(isDeletable);
  const allShownSelected = deletableShown.length > 0 && deletableShown.every((l) => selectedIds.has(l.id));
  const toggleOne = (id) => setSelectedIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAllShown = () => setSelectedIds((prev) => {
    const n = new Set(prev);
    if (allShownSelected) deletableShown.forEach((l) => n.delete(l.id)); else deletableShown.forEach((l) => n.add(l.id));
    return n;
  });

  const doDeleteSelected = async () => {
    setPurging(true);
    try {
      const res = await api('/api/admin/activity-logs/delete-selected', { method: 'POST', body: { ids: Array.from(selectedIds) } });
      setNotice({ tone: 'success', text: `${res.deleted} log terpilih dihapus${res.skipped ? `, ${res.skipped} dilewati (belum berusia ${MIN_DELETE_DAYS} hari)` : ''}.` });
      setSelectedIds(new Set());
      fetchLogs();
    } catch (err) {
      setNotice({ tone: 'error', text: err?.message || 'Gagal menghapus log terpilih.' });
    } finally {
      setConfirmSelected(false);
      setPurging(false);
    }
  };

  const getActionBadge = (type = '', label = '') => {
    const info = actionInfo(type);
    const Icon = info.icon;
    return (
      <span className={`activity-action-badge ${info.cls}`}>
        <Icon size={12} />
        {label || info.label}
      </span>
    );
  };

  const exportCSV = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredLogs.map((l) =>
      [l.id, l.timestamp, l.admin_name, l.admin_role, l.action_label, l.entity_name, l.details].map(esc).join(',')
    );
    const csv = ['ID,Waktu,Admin,Peran,Aksi,Target,Keterangan'].concat(rows).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pandu-log-aktivitas-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNotice({ tone: 'success', text: `${filteredLogs.length} catatan log diekspor ke CSV.` });
  };

  const fmtDate = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtTime = (d) => `${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')} WIB`;
  const verifyCount = logs.filter((l) => l.action_type === 'VERIFIKASI_DOKUMEN').length;
  const dangerCount = logs.filter((l) => actionInfo(l.action_type).cls === 'revoke').length;

  return (
    <div className="admin-page-container activity-log-page">
      {/* Header Halaman */}
      <div className="admin-page-header-row">
        <div className="admin-page-header">
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <h2>Log Aktivitas Admin</h2>
            <span className={`live-status-pill ${loadError ? 'is-offline' : ''}`}>
              <span className="live-dot" /> {loadError ? 'Terputus' : 'Live Real-Time'}
            </span>
          </div>
          {lastUpdated && <p className="subtitle is-live">Diperbarui {lastUpdated.toLocaleTimeString('id-ID').replace(/:/g, '.')}</p>}
        </div>
        <div className="admin-header-actions">
          <button type="button" className="admin-btn-sm" onClick={() => fetchLogs(true)} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} /> {loading ? 'Memuat…' : 'Segarkan'}
          </button>
          <button type="button" className="admin-btn-primary" onClick={exportCSV} disabled={filteredLogs.length === 0}>
            <Download size={15} /> Ekspor CSV
          </button>
          {canPurge && (
            <button type="button" className="admin-btn-sm" onClick={() => setPurgeOpen(true)}>
              <Trash2 size={14} /> Bersihkan Log Lama
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className={`admin-banner ${notice.tone === 'error' ? 'danger' : notice.tone}`} role="status">
          {notice.tone === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup notifikasi"><X size={16} /></button>
        </div>
      )}

      {loadError && (
        <div className="admin-banner danger" role="alert">
          <AlertCircle size={18} />
          <span>Log tidak dapat dimuat: {loadError} Data di bawah adalah yang terakhir berhasil dimuat.</span>
          <button type="button" onClick={() => fetchLogs(true)}>Coba lagi</button>
        </div>
      )}

      {/* Ringkasan Statistik Log */}
      <div className="activity-stats-row">
        <div className="activity-stat-card">
          <div className="activity-stat-icon"><ClipboardList size={18} /></div>
          <div>
            <div className="activity-stat-value">{total}</div>
            <div className="activity-stat-label">Total Aktivitas Tercatat</div>
          </div>
        </div>
        <div className="activity-stat-card">
          <div className="activity-stat-icon"><CheckCircle2 size={18} /></div>
          <div>
            <div className="activity-stat-value">{verifyCount}</div>
            <div className="activity-stat-label">Verifikasi Dokumen</div>
          </div>
        </div>
        <div className="activity-stat-card">
          <div className="activity-stat-icon"><AlertCircle size={18} /></div>
          <div>
            <div className="activity-stat-value">{dangerCount}</div>
            <div className="activity-stat-label">Penghapusan &amp; Perubahan Status</div>
          </div>
        </div>
        <div className="activity-stat-card">
          <div className="activity-stat-icon"><Users size={18} /></div>
          <div>
            <div className="activity-stat-value">
              {adminNames.length} <span className="activity-stat-unit">Admin</span>
            </div>
            <div className="activity-stat-label">Aktif di Log Terbaru</div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="activity-filter-bar">
        <div className="activity-filter-inputs">
          <div className="activity-search-wrap">
            <Search size={15} />
            <input
              type="text"
              className="activity-search-input"
              placeholder="Cari aktivitas, nama admin, atau berkas..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setVisibleCount(PAGE_SIZE); }}
            />
          </div>
          <select className="activity-select" value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); setVisibleCount(PAGE_SIZE); }} aria-label="Filter jenis aksi">
            {GROUP_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
          <select className="activity-select" value={adminFilter} onChange={(e) => { setAdminFilter(e.target.value); setVisibleCount(PAGE_SIZE); }} aria-label="Filter admin">
            <option value="Semua">{`Semua Admin (${adminNames.length})`}</option>
            {adminNames.map((adm) => <option key={adm} value={adm}>{adm}</option>)}
          </select>
          {hasFilters && (
            <button type="button" className="admin-btn-sm" onClick={resetFilters}><X size={14} /> Atur ulang</button>
          )}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          Menampilkan <strong>{Math.min(shownLogs.length, filteredLogs.length)}</strong> dari <strong>{filteredLogs.length}</strong> catatan
          {total > logs.length && <> (memuat {logs.length} terbaru dari {total})</>}
        </div>
      </div>

      {canPurge && selectedIds.size > 0 && (
        <div className="al-selection-bar" role="status">
          <strong>{selectedIds.size}</strong> log dipilih
          <span className="al-selection-actions">
            <button type="button" className="al-btn" onClick={() => setSelectedIds(new Set())}>Batal pilih</button>
            <button type="button" className="al-btn al-btn-danger" onClick={() => setConfirmSelected(true)}><Trash2 size={14} /> Hapus terpilih</button>
          </span>
        </div>
      )}

      {/* Tabel Log Aktivitas */}
      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              {canPurge && (
                <th style={{ width: '38px', textAlign: 'center' }}>
                  <input type="checkbox" className="al-check" checked={allShownSelected} disabled={deletableShown.length === 0} onChange={toggleAllShown} aria-label="Pilih semua log yang boleh dihapus" title={deletableShown.length ? 'Pilih semua yang boleh dihapus' : `Belum ada log berusia lebih dari ${MIN_DELETE_DAYS} hari`} />
                </th>
              )}
              <th style={{ width: '160px' }}>Waktu</th>
              <th>Admin Pelaksana</th>
              <th>Aksi</th>
              <th>Target / Dokumen</th>
              <th>Keterangan</th>
              <th style={{ width: '70px', textAlign: 'center' }}>Detail</th>
            </tr>
          </thead>
          <tbody>
            {shownLogs.length === 0 ? (
              <tr>
                <td colSpan={canPurge ? 7 : 6} style={{ textAlign: 'center', padding: '40px 16px' }}>
                  <ClipboardList size={36} color="var(--text-muted)" style={{ marginBottom: '8px' }} />
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {loading && logs.length === 0 ? 'Memuat log…' : hasFilters ? 'Tidak Ada Log yang Sesuai Filter' : 'Belum Ada Aktivitas Tercatat'}
                  </p>
                  {!loading && (
                    <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                      {hasFilters ? 'Coba ubah kata kunci atau atur ulang filter.' : 'Aktivitas admin akan muncul di sini begitu ada yang dilakukan.'}
                    </p>
                  )}
                </td>
              </tr>
            ) : (
              shownLogs.map((log) => {
                const dateObj = parseServerDate(log.timestamp);
                const ok = dateObj && !isNaN(dateObj.getTime());
                const relativeStr = ok ? getRelativeTime(dateObj) : '';
                return (
                  <tr key={log.id} className={`log-row is-${actionClass(log.action_type)} ${selectedIds.has(log.id) ? 'is-picked' : ''}`}>
                    {canPurge && (
                      <td style={{ textAlign: 'center' }}>
                        <input type="checkbox" className="al-check" checked={selectedIds.has(log.id)} disabled={!isDeletable(log)} onChange={() => toggleOne(log.id)} aria-label={`Pilih log #${log.id}`} title={isDeletable(log) ? 'Pilih untuk dihapus' : `Log berusia kurang dari ${MIN_DELETE_DAYS} hari dilindungi`} />
                      </td>
                    )}
                    <td style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 600 }}>{ok ? fmtDate(dateObj) : '-'}</span>
                        {relativeStr && <span className="log-relative-pill">{relativeStr}</span>}
                      </div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '11.5px', marginTop: '2px' }}>{ok ? fmtTime(dateObj) : ''}</div>
                    </td>
                    <td>
                      <div className="activity-admin-cell">
                        <span className="activity-admin-avatar" style={{ '--av': avatarColor(log.admin_name) }}>
                          {(log.admin_name || 'A').slice(0, 1).toUpperCase()}
                        </span>
                        <div className="activity-admin-info">
                          <span className="activity-admin-name">{log.admin_name}</span>
                          <span className="activity-admin-role">{log.admin_role}</span>
                        </div>
                      </div>
                    </td>
                    <td>{getActionBadge(log.action_type, log.action_label)}</td>
                    <td>
                      <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>{log.entity_name}</strong>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Tipe: {log.entity_type}</div>
                    </td>
                    <td style={{ fontSize: '12.5px', color: 'var(--text-secondary)', maxWidth: '300px' }}>{log.details}</td>
                    <td style={{ textAlign: 'center' }}>
                      <button type="button" className="action-btn" title="Lihat Rincian Audit Log" aria-label="Lihat rincian" onClick={() => setSelectedLog(log)}>
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filteredLogs.length > shownLogs.length && (
        <div style={{ textAlign: 'center' }}>
          <button type="button" className="admin-btn-sm" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
            Tampilkan {Math.min(PAGE_SIZE, filteredLogs.length - shownLogs.length)} catatan lagi
          </button>
        </div>
      )}

      {/* Modal Detail Log */}
      {selectedLog && (
        <div className="al-overlay" onClick={() => setSelectedLog(null)}>
          <div className="al-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Rincian log aktivitas">
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 22px', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ margin: 0, fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ClipboardList size={18} color="var(--primary)" /> Rincian Log Aktivitas #{selectedLog.id}
              </h3>
              <button type="button" onClick={() => setSelectedLog(null)} aria-label="Tutup" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>
            <div className="registri-modal-body" style={{ padding: '22px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Waktu Eksekusi</label>
                  <p style={{ margin: '4px 0 0', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={14} color="var(--primary)" />
                    {parseServerDate(selectedLog.timestamp)?.toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'medium' })} WIB
                  </p>
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Admin Pelaksana & Peran</label>
                  <p style={{ margin: '4px 0 0', fontWeight: 600 }}>{selectedLog.admin_name} ({selectedLog.admin_role})</p>
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Jenis Tindakan</label>
                  <div style={{ marginTop: '6px' }}>{getActionBadge(selectedLog.action_type, selectedLog.action_label)}</div>
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Target / Entitas yang Diubah</label>
                  <p style={{ margin: '4px 0 0', fontWeight: 600 }}>{selectedLog.entity_name} ({selectedLog.entity_type})</p>
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Keterangan & Catatan Sistem</label>
                  <p style={{ margin: '4px 0 0', background: 'var(--surface-sunken)', border: '1px solid var(--border-subtle)', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', lineHeight: 1.5 }}>
                    {selectedLog.details}
                  </p>
                </div>
              </div>
            </div>
            <div className="modal-footer" style={{ padding: '14px 22px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="al-btn al-btn-primary" onClick={() => setSelectedLog(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      {confirmSelected && (
        <div className="al-overlay" onClick={() => !purging && setConfirmSelected(false)}>
          <div className="al-modal al-modal-sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Hapus log terpilih">
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 22px', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ margin: 0, fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Trash2 size={18} color="var(--danger)" /> Hapus {selectedIds.size} log?
              </h3>
              <button type="button" onClick={() => setConfirmSelected(false)} disabled={purging} aria-label="Tutup" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>
            <div className="registri-modal-body" style={{ padding: '22px' }}>
              <p className="al-warn"><AlertCircle size={14} /> Tidak dapat dibatalkan.</p>
            </div>
            <div className="modal-footer" style={{ padding: '14px 22px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="al-btn" onClick={() => setConfirmSelected(false)} disabled={purging}>Batal</button>
              <button type="button" className="al-btn al-btn-danger" onClick={doDeleteSelected} disabled={purging}>{purging ? 'Menghapus…' : 'Ya, hapus'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Bersihkan Log Lama (Super Admin) */}
      {purgeOpen && (
        <div className="al-overlay" onClick={() => !purging && setPurgeOpen(false)}>
          <div className="al-modal al-modal-sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Bersihkan log lama">
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 22px', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ margin: 0, fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Trash2 size={18} color="var(--danger)" /> Bersihkan Log Lama
              </h3>
              <button type="button" onClick={() => setPurgeOpen(false)} disabled={purging} aria-label="Tutup" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>
            <div className="registri-modal-body" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 600 }} htmlFor="purge-days">Hapus log yang sudah lebih dari</label>
              <select id="purge-days" className="activity-select" value={purgeDays} onChange={(e) => setPurgeDays(Number(e.target.value))}>
                {RANGE_OPTIONS.map((o) => <option key={o.days} value={o.days}>{o.label}</option>)}
              </select>
              <p className="al-preview">
                {purgePreview === null ? 'Menghitung…' : purgePreview === 0 ? `Belum ada log yang berusia lebih dari ${RANGE_OPTIONS.find((o) => o.days === purgeDays)?.label.split(' (')[0]}, jadi tidak ada yang perlu dihapus.` : <><strong>{purgePreview}</strong> log akan dihapus.</>}
              </p>
              {oldestLog && purgePreview === 0 && (
                <p className="al-preview">Log yang tersimpan: <strong style={{ color: 'inherit' }}>{fmtDate(parseServerDate(oldestLog))}</strong>{logs[0] && <> sampai <strong style={{ color: 'inherit' }}>{fmtDate(parseServerDate(logs[0].timestamp))}</strong></>}.</p>
              )}
              <p className="al-warn"><AlertCircle size={14} /> Tidak dapat dibatalkan.</p>
            </div>
            <div className="modal-footer" style={{ padding: '14px 22px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="al-btn" onClick={() => setPurgeOpen(false)} disabled={purging}>Batal</button>
              <button type="button" className="al-btn al-btn-danger" onClick={doPurge} disabled={purging || !purgePreview}>
                {purging ? 'Menghapus…' : 'Ya, hapus log lama'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActivityLog;
