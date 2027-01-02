import React, { useEffect, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Bell, ChevronDown, ChevronRight, Menu } from 'lucide-react';
import { api, auth } from '../../api/client';
import { useI18n } from '../../i18n';
import LanguageSwitcher from '../i18n/LanguageSwitcher';
import ThemeSwitcher from '../theme/ThemeSwitcher';
import { canAccessAdminPath } from './adminAccess';
import './AdminHeader.css';

/* One map, so a new route can never fall through to a generic title the way
   /registri, /validasi and /evaluasi previously did. */
const PAGE_TITLES = [
  ['/admin/dashboard', 'anav.title.dashboard'],
  ['/admin/aktivitas', 'anav.activityLog'],
  ['/admin/log', 'anav.activityLog'],
  ['/admin/activity-log', 'anav.activityLog'],
  ['/admin/multi-admin', 'anav.multiAdmin'],
  ['/admin/registri', 'anav.registry'],
  ['/admin/ocr', 'anav.ocr'],
  ['/admin/validasi', 'anav.validation'],
  ['/admin/info', 'ainfo.title'],
  ['/admin/evaluasi', 'anav.evaluation'],
  ['/admin/faq', 'anav.title.faq'],
  ['/admin/laporan', 'alap.title'],
  ['/admin/pengaturan', 'anav.title.settings'],
  ['/admin/mahasiswa', 'anav.title.students'],
  ['/admin/dokumen', 'anav.title.officialDocs'],
  ['/admin/proposal', 'anav.title.proposal'],
  ['/admin/bimbingan', 'anav.title.supervision'],
];

const ROLE_NAMES = {
  super_admin: 'Super Admin',
  admin_akademik: 'Admin Akademik',
  admin_kemahasiswaan: 'Admin Kemahasiswaan',
  admin_penjamin_mutu: 'Admin Penjamin Mutu',
  admin_auditor: 'Admin Auditor',
  admin: 'Administrator',
};

const formatRole = (role) => ROLE_NAMES[role] || (role ? role.replace(/_/g, ' ') : 'Administrator');

const AdminHeader = ({ onMenu, navOpen = false }) => {
  const location = useLocation();
  const { t } = useI18n();
  const user = auth.user;
  const [pending, setPending] = useState(0);

  /* The bell shows something real: documents waiting for validation.
     Re-checked on every admin navigation. */
  useEffect(() => {
    api(`/api/documents?status=${encodeURIComponent('Menunggu Validasi')}`)
      .then(rows => setPending(rows.length))
      .catch(() => setPending(0));
  }, [location.pathname]);

  const match = PAGE_TITLES.find(([prefix]) => location.pathname.startsWith(prefix));
  const title = match ? t(match[1]) : t('anav.title.fallback');

  const initials = (user?.name || user?.username || 'Admin')
    .split(' ')
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();

  return (
    <header className="admin-header">
      <button
        type="button"
        className="admin-menu-btn"
        onClick={onMenu}
        aria-label="Buka menu"
        aria-expanded={navOpen}
      >
        <Menu size={20} />
      </button>
      <nav className="admin-breadcrumb" aria-label={t('anav.breadcrumb')}>
        <Link to="/admin/dashboard">{t('common.admin')}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">{title}</span>
      </nav>

      <div className="admin-header-actions">
        <LanguageSwitcher className="admin-header-lang" />
        <LanguageSwitcher compact className="admin-header-lang-compact" />
        <ThemeSwitcher />
        <Link
          to={canAccessAdminPath('/admin/validasi') ? '/admin/validasi' : '/admin/dashboard'}
          className="admin-header-notification"
          aria-label={pending ? t('anav.pending', { n: pending }) : t('anav.noPending')}
          title={pending ? t('anav.pending', { n: pending }) : t('anav.noPending')}
        >
          <Bell size={18} />
          {pending > 0 && <span className="admin-notification-count tabular" aria-hidden="true">{pending > 9 ? '9+' : pending}</span>}
        </Link>

        <Link to="/admin/pengaturan" className="admin-header-profile">
          <div className="admin-profile-avatar">{initials}</div>
          <div className="admin-profile-info">
            <span className="admin-profile-name">{user?.name || user?.username || 'Admin'}</span>
            <span className="admin-profile-role">{formatRole(user?.role)}</span>
          </div>
          <ChevronDown size={16} aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
};

export default AdminHeader;
