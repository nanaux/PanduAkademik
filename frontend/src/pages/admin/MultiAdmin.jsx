import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Shield,
  ShieldCheck,
  BookOpen,
  Megaphone,
  UserPlus,
  Check,
  X,
  Mail,
  KeyRound,
  Edit2,
  Trash2,
  Search,
  Filter,
  Clock,
  AlertCircle,
  CheckCircle2,
  Info,
  User,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { api, auth } from '../../api/client';
import { parseServerDate } from '../../utils/time';
import '../../components/layout/AdminTable.css';
import './multi-admin.css';

const ROLES_INFO = [
  {
    key: 'super_admin',
    name: 'Super Admin',
    code: 'SUPER_ADMIN',
    desc: 'Otoritas penuh atas arsitektur sistem, konfigurasi kunci AI, dan manajemen akun admin.',
    icon: ShieldCheck,
  },
  {
    key: 'admin_akademik',
    name: 'Admin Akademik',
    code: 'ADMIN_AKADEMIK',
    desc: 'Pengelolaan registri dokumen resmi, SK Rektor, kurikulum, dan validasi pengetahuan RAG.',
    icon: BookOpen,
  },
  {
    key: 'admin_kemahasiswaan',
    name: 'Admin Kemahasiswaan',
    code: 'ADMIN_KEMAHASISWAAN',
    desc: 'Pengelolaan informasi beasiswa, pengumuman ormawa, panduan kegiatan, dan butir FAQ.',
    icon: Megaphone,
  },
];

const PERMISSIONS_CATEGORIES = [
  {
    category: 'Sistem & Autentikasi',
    items: [
      { feature: 'Kelola Akun Admin & Reset Password', super: true, akademik: false, kemahasiswaan: false },
      { feature: 'Pengaturan Kunci API & Konfigurasi AI', super: true, akademik: false, kemahasiswaan: false },
    ],
  },
  {
    category: 'Knowledge Base & Registri Dokumen',
    items: [
      { feature: 'Unggah & Registrasi Berkas Dokumen Resmi', super: true, akademik: true, kemahasiswaan: false },
      { feature: 'Verifikasi & Validasi Dokumen RAG', super: true, akademik: true, kemahasiswaan: false },
      { feature: 'Pembaruan Status & Masa Berlaku Dokumen', super: true, akademik: true, kemahasiswaan: false },
      { feature: 'Jalankan Pemindaian OCR Dokumen', super: true, akademik: true, kemahasiswaan: true },
    ],
  },
  {
    category: 'Layanan Kampus & Monitoring',
    items: [
      { feature: 'Kelola Info Kampus (Beasiswa, Lomba, Agenda)', super: true, akademik: false, kemahasiswaan: true },
      { feature: 'Kelola Butir FAQ & Tiket Bantuan', super: true, akademik: false, kemahasiswaan: true },
      { feature: 'Akses Learning Analytics & Evaluasi Kualitas', super: true, akademik: true, kemahasiswaan: false },
      { feature: 'Akses Rekam Jejak (Log Aktivitas Sistem)', super: true, akademik: true, kemahasiswaan: true },
    ],
  },
];

const MATRIX_COLS = [
  { key: 'super', name: 'Super Admin', icon: ShieldCheck, color: '#8b5cf6' },
  { key: 'akademik', name: 'Admin Akademik', icon: BookOpen, color: '#2f7fd1' },
  { key: 'kemahasiswaan', name: 'Admin Kemahasiswaan', icon: Megaphone, color: '#12a594' },
];
const MATRIX_TOTAL = PERMISSIONS_CATEGORIES.reduce((n, c) => n + c.items.length, 0);

/* "Terakhir aktif": waktu masuk terakhir akun (dicatat server saat login). */
const formatLastLogin = (iso) => {
  if (!iso) return 'Belum pernah masuk';
  const d = parseServerDate(iso);
  if (!d || isNaN(d.getTime())) return '—';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 2) return 'Baru saja';
  if (mins < 60) return `${mins} menit lalu`;
  const sameDay = d.toDateString() === new Date().toDateString();
  const hm = `${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')} WIB`;
  if (sameDay) return `Hari ini, ${hm}`;
  const days = Math.floor(mins / 1440);
  if (days <= 1) return `Kemarin, ${hm}`;
  if (days < 7) return `${days} hari lalu`;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const MultiAdmin = () => {
  const [admins, setAdmins] = useState([]);
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [modalType, setModalType] = useState(null); // 'form' | 'reset-password' | 'delete' | null
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [notice, setNotice] = useState(null);
  const [formError, setFormError] = useState('');
  const [matrixQuery, setMatrixQuery] = useState('');
  const [matrixFocus, setMatrixFocus] = useState('all');

  const matrixCounts = useMemo(() => MATRIX_COLS.reduce((acc, col) => {
    acc[col.key] = PERMISSIONS_CATEGORIES.reduce((n, c) => n + c.items.filter((i) => i[col.key]).length, 0);
    return acc;
  }, {}), []);

  const matrixRows = useMemo(() => {
    const q = matrixQuery.trim().toLowerCase();
    return PERMISSIONS_CATEGORIES
      .map((c) => ({ ...c, items: c.items.filter((i) => !q || i.feature.toLowerCase().includes(q)) }))
      .filter((c) => c.items.length);
  }, [matrixQuery]);

  // Form input state
  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'super_admin',
    status: 'Aktif',
  });
  const [newPassword, setNewPassword] = useState('');

  const getRole = (roleKey) => ROLES_INFO.find((r) => r.key === roleKey) || ROLES_INFO[0];

  const mapAdminUser = (u) => {
    const roleObj = ROLES_INFO.find((r) => r.key === u.role) || ROLES_INFO[0];
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      roleLabel: roleObj.name,
      status: u.is_active ? 'Aktif' : 'Nonaktif',
      last_login: formatLastLogin(u.last_login_at),
    };
  };

  const fetchAdmins = () =>
    api('/api/admin/users')
      .then((data) => {
        if (Array.isArray(data)) setAdmins(data.map(mapAdminUser));
      })
      .catch((err) => {
        setNotice({ tone: 'error', text: `Daftar admin tidak dapat dimuat: ${err?.message || 'server tidak terjangkau'}.` });
      })


  useEffect(() => {
    fetchAdmins();
  }, []);

  // Filtered admin records
  const visibleAdmins = useMemo(() => {
    return admins.filter((admin) => {
      const matchSearch =
        !searchQuery ||
        admin.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        admin.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchRole = roleFilter === 'Semua' || admin.role === roleFilter;
      const matchStatus = statusFilter === 'Semua' || admin.status === statusFilter;
      return matchSearch && matchRole && matchStatus;
    });
  }, [admins, searchQuery, roleFilter, statusFilter]);

  const handleRoleCardClick = (roleKey) => {
    setRoleFilter((prev) => (prev === roleKey ? 'Semua' : roleKey));
  };

  const openAdd = () => {
    setSelectedAdmin(null);
    setForm({ name: '', email: '', role: 'super_admin', status: 'Aktif' });
    setFormError('');
    setModalType('form');
  };

  const openEdit = (admin) => {
    setSelectedAdmin(admin);
    setForm({
      name: admin.name,
      email: admin.email,
      role: admin.role,
      status: admin.status || 'Aktif',
    });
    setFormError('');
    setModalType('form');
  };

  const openResetPassword = (admin) => {
    setSelectedAdmin(admin);
    setNewPassword(`UNP-${Math.floor(1000 + Math.random() * 9000)}#`);
    setFormError('');
    setModalType('reset-password');
  };

  const openDelete = (admin) => {
    setSelectedAdmin(admin);
    setFormError('');
    setModalType('delete');
  };

  const closeModal = () => {
    setModalType(null);
    setSelectedAdmin(null);
    setFormError('');
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) {
      setFormError('Nama lengkap dan email institusi wajib diisi.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      if (selectedAdmin) {
        await api(`/api/admin/users/${selectedAdmin.id}`, {
          method: 'PATCH',
          body: { name: form.name.trim(), email: form.email.trim(), role: form.role, is_active: form.status === 'Aktif' },
        });
        setNotice({ tone: 'success', text: `Data akun ${form.name.trim()} berhasil diperbarui.` });
      } else {
        const defaultPwd = `UNP-${Math.floor(1000 + Math.random() * 9000)}#`;
        await api('/api/admin/users', {
          method: 'POST',
          body: { name: form.name.trim(), email: form.email.trim(), role: form.role, password: defaultPwd },
        });
        setNotice({
          tone: 'success',
          text: `Akun ${form.name.trim()} berhasil dibuat. Kata sandi awal: ${defaultPwd} (catat sekarang, tidak akan ditampilkan lagi).`,
        });
      }
      await fetchAdmins();
      closeModal();
    } catch (err) {
      setFormError(err?.message || 'Gagal menyimpan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (newPassword.trim().length < 8) {
      setFormError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      await api(`/api/admin/users/${selectedAdmin.id}/reset-password`, { method: 'POST', body: { password: newPassword.trim() } });
      setNotice({ tone: 'success', text: `Kata sandi untuk ${selectedAdmin.name} berhasil direset. Sampaikan kata sandi barunya kepada yang bersangkutan.` });
      closeModal();
    } catch (err) {
      setFormError(err?.message || 'Gagal mereset kata sandi.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAdmin = async () => {
    setBusy(true);
    setFormError('');
    try {
      await api(`/api/admin/users/${selectedAdmin.id}`, { method: 'DELETE' });
      setNotice({ tone: 'info', text: `Akun admin ${selectedAdmin.name} dihapus. Riwayat aktivitasnya tetap tersimpan di Log Aktivitas.` });
      await fetchAdmins();
      closeModal();
    } catch (err) {
      setFormError(err?.message || 'Gagal menghapus akun.');
    } finally {
      setBusy(false);
    }
  };

  const hasActiveFilters = searchQuery !== '' || roleFilter !== 'Semua' || statusFilter !== 'Semua';

  return (
    <div className="admin-page-container multi-admin-page">
      {/* Header Halaman */}
      <div className="admin-page-header-row multi-admin-header-row">
        <div className="admin-page-header">
          <h2>Manajemen Kelola Admin</h2>
          <p className="subtitle">
            Pembagian wewenang dan hak akses administratif sivitas akademika Universitas Negeri Padang.
          </p>
        </div>
        <div className="admin-header-actions multi-admin-header-actions">
          <button type="button" className="admin-btn-primary" onClick={openAdd}>
            <UserPlus size={15} /> Tambah Admin Baru
          </button>
        </div>
      </div>

      {/* Banner Feedback Notice */}
      {notice && (
        <div className={`admin-banner ${notice.tone}`} role="status">
          {notice.tone === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup notifikasi">
            <X size={16} />
          </button>
        </div>
      )}

      {/* 3 Kartu Ringkasan Peran Admin (Filter Cepat) */}
      <div className="admin-role-cards-grid">
        {ROLES_INFO.map((role) => {
          const Icon = role.icon;
          const count = admins.filter((a) => a.role === role.key).length;
          const isActive = roleFilter === role.key;

          return (
            <div
              className={`admin-role-card ${isActive ? 'is-active' : ''}`}
              key={role.key}
              onClick={() => handleRoleCardClick(role.key)}
              title={`Klik untuk ${isActive ? 'melepas filter' : `memfilter daftar admin ${role.name}`}`}
            >
              <div className="admin-role-header">
                <div className="admin-role-icon">
                  <Icon size={18} />
                </div>
                <div className="admin-role-title-wrap">
                  <span className="admin-role-title">{role.name}</span>
                  <span className="admin-role-code">{role.code}</span>
                </div>
              </div>

              <p className="admin-role-desc">{role.desc}</p>

              <div className="admin-role-footer">
                <span className="admin-role-count-pill">
                  <span className="admin-role-count-dot"></span>
                  {count} Akun Terdaftar
                </span>
                <span className="admin-role-filter-indicator">
                  {isActive ? 'Aktif' : 'Klik Filter'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="multi-admin-toolbar">
        <div className="multi-admin-search-input">
          <Search size={16} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Cari nama admin atau email institusi..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="multi-admin-filter-group">
          <div className="multi-admin-filter-select">
            <Filter size={14} color="var(--text-muted)" />
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="Semua">Semua Peran (3 Peran)</option>
              {ROLES_INFO.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="multi-admin-filter-select">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="Semua">Semua Status</option>
              <option value="Aktif">Aktif</option>
              <option value="Nonaktif">Nonaktif</option>
            </select>
          </div>
        </div>
      </div>

      {/* Meta Row (Jumlah Data & Reset Filter) */}
      <div className="multi-admin-meta-row">
        <span>
          Menampilkan <strong>{visibleAdmins.length}</strong> dari {admins.length} akun admin terdaftar
          {roleFilter !== 'Semua' && (
            <> · Filter: <strong>{getRole(roleFilter).name}</strong></>
          )}
          {statusFilter !== 'Semua' && (
            <> · Status: <strong>{statusFilter}</strong></>
          )}
          {searchQuery && (
            <> · Cari: <strong>&ldquo;{searchQuery}&rdquo;</strong></>
          )}
        </span>

        {hasActiveFilters && (
          <button
            type="button"
            className="multi-admin-clear-filter-btn"
            onClick={() => {
              setSearchQuery('');
              setRoleFilter('Semua');
              setStatusFilter('Semua');
            }}
          >
            Reset Semua Filter
          </button>
        )}
      </div>

      {/* Tabel Akun Admin Aktif */}
      <div className="multi-admin-table-card">
        <div className="multi-admin-table-header-bar">
          <h3 className="multi-admin-table-title">
            <Users size={17} color="var(--primary)" />
            Daftar Akun Admin Sistem ({visibleAdmins.length} Admin)
          </h3>
          <span className="multi-admin-table-subtitle">Hak akses terisolasi per peran</span>
        </div>

        <div className="matrix-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Nama Admin</th>
                <th>Email Institusi</th>
                <th>Peran / Role</th>
                <th>Status</th>
                <th>Terakhir Aktif</th>
                <th style={{ width: '110px', textAlign: 'center' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {visibleAdmins.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="admin-empty-state">
                      <Users size={32} color="var(--text-muted)" />
                      <h4>Tidak Ada Akun Admin Ditemukan</h4>
                      <p>Tidak ada data admin yang cocok dengan kriteria pencarian atau filter yang dipilih.</p>
                      <button
                        type="button"
                        className="admin-link-btn"
                        onClick={() => {
                          setSearchQuery('');
                          setRoleFilter('Semua');
                          setStatusFilter('Semua');
                        }}
                      >
                        Reset Filter
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleAdmins.map((admin) => {
                  const roleObj = getRole(admin.role);
                  const isCurrentAdmin = Boolean(auth.user?.email) && admin.email.toLowerCase() === auth.user.email.toLowerCase();

                  return (
                    <tr key={admin.id}>
                      <td>
                        <div className="admin-user-cell">
                          <div className="admin-avatar-circle">
                            {admin.name.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="admin-user-info">
                            <span className="admin-user-name">
                              {admin.name}
                              {isCurrentAdmin && <span className="current-user-tag">Akun Anda</span>}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="admin-email-cell">
                          <Mail size={13} color="var(--text-muted)" />
                          <span>{admin.email}</span>
                        </div>
                      </td>

                      <td>
                        <span className={`admin-role-pill ${admin.role === 'super_admin' ? 'is-super' : ''}`}>
                          {admin.roleLabel}
                        </span>
                      </td>

                      <td>
                        <span className={`admin-status-pill ${admin.status === 'Aktif' ? 'active' : 'inactive'}`}>
                          <span className="status-indicator-dot"></span>
                          {admin.status}
                        </span>
                      </td>

                      <td>
                        <div className="admin-login-cell">
                          <Clock size={12} />
                          <span>{admin.last_login}</span>
                        </div>
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <div className="admin-actions-group">
                          <button
                            type="button"
                            className="admin-table-icon-btn edit"
                            title="Ubah Data & Peran Admin"
                            onClick={() => openEdit(admin)}
                          >
                            <Edit2 size={13.5} />
                          </button>
                          <button
                            type="button"
                            className="admin-table-icon-btn key"
                            title="Reset Kata Sandi"
                            onClick={() => openResetPassword(admin)}
                          >
                            <KeyRound size={13.5} />
                          </button>
                          <button
                            type="button"
                            className="admin-table-icon-btn delete"
                            title="Hapus / Nonaktifkan Akun"
                            onClick={() => openDelete(admin)}
                          >
                            <Trash2 size={13.5} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Matriks Perbandingan Hak Akses (RBAC Matrix) */}
      <div className="matrix-card">
        <div className="matrix-card-header">
          <div className="matrix-header-title-wrap">
            <h3>
              <span className="matrix-title-icon"><ShieldCheck size={18} /></span>
              Matriks Pembagian Hak Akses (RBAC Matrix)
            </h3>
            <p className="matrix-card-subtitle">
              Peta isolasi wewenang dan izin modul untuk setiap peran admin di sistem Pandu.
            </p>
          </div>
          <div className="matrix-legend" aria-hidden="true">
            <span><i className="lg-yes"><Check size={11} /></i> Diizinkan</span>
            <span><i className="lg-no">—</i> Tidak ada akses</span>
          </div>
        </div>

        <div className="matrix-toolbar">
          <div className="matrix-search">
            <Search size={15} />
            <input
              type="search"
              value={matrixQuery}
              onChange={(e) => setMatrixQuery(e.target.value)}
              placeholder="Cari fitur atau modul..."
              aria-label="Cari fitur"
            />
          </div>
          <div className="matrix-focus" role="group" aria-label="Sorot peran">
            <button
              type="button"
              className={`matrix-focus-chip ${matrixFocus === 'all' ? 'is-on' : ''}`}
              onClick={() => setMatrixFocus('all')}
            >
              Semua peran
            </button>
            {MATRIX_COLS.map((col) => (
              <button
                key={col.key}
                type="button"
                className={`matrix-focus-chip ${matrixFocus === col.key ? 'is-on' : ''}`}
                style={{ '--rc': col.color }}
                onClick={() => setMatrixFocus(matrixFocus === col.key ? 'all' : col.key)}
              >
                <i className="dot" /> {col.name}
              </button>
            ))}
          </div>
        </div>

        <div className="matrix-table-wrap">
          <table className="matrix-table" data-focus={matrixFocus}>
            <thead>
              <tr>
                <th className="matrix-th-feature">Fitur & Modul Sistem</th>
                {MATRIX_COLS.map((col) => {
                  const Icon = col.icon;
                  const n = matrixCounts[col.key];
                  return (
                    <th key={col.key} className="matrix-th-role" data-col={col.key} style={{ '--rc': col.color }}>
                      <span className="matrix-role-head">
                        <span className="matrix-role-icon"><Icon size={15} /></span>
                        <span className="matrix-role-name">{col.name}</span>
                        <span className="matrix-role-count">{n} dari {MATRIX_TOTAL} fitur</span>
                        <span className="matrix-role-bar"><i style={{ width: `${(n / MATRIX_TOTAL) * 100}%` }} /></span>
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {matrixRows.length === 0 && (
                <tr><td colSpan={4} className="matrix-empty">Tidak ada fitur yang cocok dengan "{matrixQuery}".</td></tr>
              )}
              {matrixRows.map((cat, cIdx) => (
                <React.Fragment key={cIdx}>
                  <tr className="matrix-category-row">
                    <td colSpan={4}>
                      <span className="matrix-cat-bar" />
                      {cat.category}
                      <span className="matrix-cat-count">{cat.items.length} fitur</span>
                    </td>
                  </tr>
                  {cat.items.map((perm, pIdx) => (
                    <tr key={`${cIdx}-${pIdx}`} className="matrix-row">
                      <td>
                        <span className="matrix-feature-name">{perm.feature}</span>
                      </td>
                      {MATRIX_COLS.map((col) => (
                        <td key={col.key} data-col={col.key} style={{ '--rc': col.color }}>
                          {perm[col.key] ? (
                            <span className="rbac-check-yes" title={`${col.name}: diizinkan`}><Check size={14} strokeWidth={3} /></span>
                          ) : (
                            <span className="rbac-check-no" title={`${col.name}: tidak memiliki akses`}>—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit Admin */}
      {modalType === 'form' && (
        <div className="multi-admin-modal-overlay" onClick={closeModal}>
          <div className="multi-admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="multi-admin-modal-header">
              <div className="multi-admin-modal-title-group">
                <div className="multi-admin-modal-icon-badge">
                  <User size={18} />
                </div>
                <div>
                  <h3>{selectedAdmin ? 'Ubah Data & Hak Akses Admin' : 'Tambah Akun Admin Baru'}</h3>
                  <p>{selectedAdmin ? 'Perbarui informasi identitas atau peran pengguna' : 'Buat akun administratif baru dengan peran spesifik'}</p>
                </div>
              </div>
              <button type="button" className="multi-admin-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveForm}>
              <div className="multi-admin-modal-body">
                <div className="multi-admin-notice-box">
                  <Info size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>Akun admin akan otomatis mendapatkan izin dan isolasi modul sesuai peran yang dipilih.</span>
                </div>

                {formError && (
                  <p className="form-error" role="alert" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertCircle size={14} /> {formError}
                  </p>
                )}

                <div className="multi-admin-form-group">
                  <label htmlFor="admin-input-name">Nama Lengkap & Gelar *</label>
                  <div className="multi-admin-input-wrap">
                    <User size={15} className="multi-admin-input-icon" />
                    <input
                      id="admin-input-name"
                      type="text"
                      className="multi-admin-form-input"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Contoh: Hanna Fadilah"
                      required
                    />
                  </div>
                </div>

                <div className="multi-admin-form-group">
                  <label htmlFor="admin-input-email">Email Institusi Resmi UNP *</label>
                  <div className="multi-admin-input-wrap">
                    <Mail size={15} className="multi-admin-input-icon" />
                    <input
                      id="admin-input-email"
                      type="email"
                      className="multi-admin-form-input"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="nama@unp.ac.id"
                      required
                    />
                  </div>
                </div>

                <div className="multi-admin-form-group">
                  <label htmlFor="admin-select-role">Peran & Tanggung Jawab *</label>
                  <div className="multi-admin-input-wrap">
                    <Shield size={15} className="multi-admin-input-icon" />
                    <select
                      id="admin-select-role"
                      className="multi-admin-select"
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                    >
                      {ROLES_INFO.map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.name} ({r.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="multi-admin-role-preview-box">
                  <strong>Lingkup Peran:</strong> {getRole(form.role).desc}
                </div>

                <div className="multi-admin-form-group">
                  <label htmlFor="admin-select-status">Status Akun</label>
                  <select
                    id="admin-select-status"
                    className="multi-admin-form-input"
                    style={{ paddingLeft: '12px' }}
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="Aktif">Aktif (Dapat Login & Mengelola Sistem)</option>
                    <option value="Nonaktif">Nonaktif (Akses Sementara Ditangguhkan)</option>
                  </select>
                </div>
              </div>

              <div className="multi-admin-modal-footer">
                <button type="button" className="multi-admin-btn-secondary" onClick={closeModal}>
                  Batal
                </button>
                <button type="submit" className="multi-admin-btn-primary" disabled={busy}>
                  {selectedAdmin ? 'Simpan Perubahan' : 'Daftarkan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reset Kata Sandi */}
      {modalType === 'reset-password' && selectedAdmin && (
        <div className="multi-admin-modal-overlay" onClick={closeModal}>
          <div className="multi-admin-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="multi-admin-modal-header">
              <div className="multi-admin-modal-title-group">
                <div className="multi-admin-modal-icon-badge warning">
                  <KeyRound size={18} />
                </div>
                <div>
                  <h3>Reset Kata Sandi</h3>
                  <p>{selectedAdmin.name}</p>
                </div>
              </div>
              <button type="button" className="multi-admin-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePassword}>
              <div className="multi-admin-modal-body">
                <div className="multi-admin-notice-box">
                  <Info size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>Sandi baru akan diaktifkan segera. Bagikan sandi ini secara aman ke pemilik akun terkait.</span>
                </div>

                {formError && (
                  <p className="form-error" role="alert" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertCircle size={14} /> {formError}
                  </p>
                )}

                <div className="multi-admin-form-group">
                  <label htmlFor="admin-new-password">Kata Sandi Baru</label>
                  <div className="multi-admin-input-wrap">
                    <Lock size={15} className="multi-admin-input-icon" />
                    <input
                      id="admin-new-password"
                      type="text"
                      className="multi-admin-form-input"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <button
                  type="button"
                  className="multi-admin-btn-secondary"
                  style={{ alignSelf: 'flex-start', fontSize: '12px', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '5px' }}
                  onClick={() => setNewPassword(`UNP-${Math.floor(1000 + Math.random() * 9000)}#`)}
                >
                  <RefreshCw size={12} /> Buat Sandi Acak
                </button>
              </div>

              <div className="multi-admin-modal-footer">
                <button type="button" className="multi-admin-btn-secondary" onClick={closeModal}>
                  Batal
                </button>
                <button type="submit" className="multi-admin-btn-primary" disabled={busy}>
                  Perbarui Sandi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Akun */}
      {modalType === 'delete' && selectedAdmin && (
        <div className="multi-admin-modal-overlay" onClick={closeModal}>
          <div className="multi-admin-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="multi-admin-modal-header">
              <div className="multi-admin-modal-title-group">
                <div className="multi-admin-modal-icon-badge danger">
                  <Trash2 size={18} />
                </div>
                <div>
                  <h3>Konfirmasi Hapus Akun</h3>
                  <p>Tindakan penonaktifan akun administratif</p>
                </div>
              </div>
              <button type="button" className="multi-admin-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <div className="multi-admin-modal-body">
              <div className="multi-admin-notice-box danger">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Apakah Anda yakin ingin menghapus akun <strong>{selectedAdmin.name}</strong> ({selectedAdmin.roleLabel})?
                  Akses admin ini ke sistem Pandu akan langsung dicabut.
                </span>
              </div>

              {formError && (
                <p className="form-error" role="alert" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertCircle size={14} /> {formError}
                </p>
              )}
            </div>

            <div className="multi-admin-modal-footer">
              <button type="button" className="multi-admin-btn-secondary" onClick={closeModal}>
                Batal
              </button>
              <button type="button" className="multi-admin-btn-danger" onClick={handleDeleteAdmin} disabled={busy}>
                Hapus Akun
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MultiAdmin;
