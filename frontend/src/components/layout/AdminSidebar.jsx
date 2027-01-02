import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Library,
  ScanText,
  CheckSquare,
  BarChart4,
  HelpCircle,
  Settings,
  LogOut,
  Megaphone,
  LifeBuoy,
  ClipboardList,
  Users,
} from 'lucide-react';
import { api, auth } from '../../api/client';
import '../../pages/admin/laporan.css';
import './AdminSidebar.css';
import BrandMark from '../brand/BrandMark';
import { useI18n } from '../../i18n';
import { canAccessAdminPath } from './adminAccess';

/* Grouped so the sidebar reads as three jobs rather than one flat list:
   get documents in, keep quality honest, run the system. */
const menuGroups = [
  {
    label: 'anav.group.overview',
    items: [
      { path: '/admin/dashboard', hue: 'blue', name: 'anav.dashboard', icon: LayoutDashboard },
      { path: '/admin/aktivitas', hue: 'violet', name: 'anav.activityLog', icon: ClipboardList },
    ],
  },
  {
    label: 'anav.group.documents',
    items: [
      { path: '/admin/registri', hue: 'teal', name: 'anav.registry', icon: Library },
      { path: '/admin/ocr', hue: 'sky', name: 'anav.ocr', icon: ScanText },
      { path: '/admin/validasi', hue: 'green', name: 'anav.validation', icon: CheckSquare },
      { path: '/admin/info', hue: 'amber', name: 'ainfo.nav', icon: Megaphone },
    ],
  },
  {
    label: 'anav.group.quality',
    items: [
      { path: '/admin/evaluasi', hue: 'violet', name: 'anav.evaluation', icon: BarChart4 },
      { path: '/admin/multi-admin', hue: 'rose', name: 'anav.multiAdmin', icon: Users },
      { path: '/admin/faq', hue: 'sky', name: 'anav.faq', icon: HelpCircle },
      { path: '/admin/laporan', hue: 'rose', name: 'alap.nav', icon: LifeBuoy, badge: 'support' },
      { path: '/admin/pengaturan', hue: 'blue', name: 'anav.settings', icon: Settings },
    ],
  },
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

const AdminSidebar = ({ open = false, onNavigate }) => {
  const navigate = useNavigate();
  const { t } = useI18n();
  // Jumlah laporan pengguna yang belum ditangani (diperbarui tiap 2 menit & setelah admin membalas).
  const [newReports, setNewReports] = useState(0);
  useEffect(() => {
    const load = () => api('/api/support/stats').then(s => setNewReports(s.baru || 0)).catch(() => {});
    load();
    const id = setInterval(load, 120000);
    window.addEventListener('pandu_support_update', load);
    return () => { clearInterval(id); window.removeEventListener('pandu_support_update', load); };
  }, []);
  const user = auth.user;

  /* Signing out has to drop the token, not just change the URL. */
  const signOut = () => {
    auth.clear();
    navigate('/login', { replace: true });
  };

  return (
    <aside className={`admin-sidebar ${open ? 'is-open' : ''}`} onClick={(e) => { if (e.target.closest('a')) onNavigate?.(); }}>
      <div className="admin-sidebar-header">
        <BrandMark size={34} className="admin-sidebar-mark" />
        <div>
          <div className="admin-sidebar-title">Pandu</div>
          <div className="admin-sidebar-sub">{t('anav.panel')}</div>
        </div>
      </div>

      <nav className="admin-sidebar-nav">
        {menuGroups.map(group => ({ ...group, items: group.items.filter(i => canAccessAdminPath(i.path)) })).filter(g => g.items.length).map(group => (
          <div className="admin-sidebar-group" key={group.label}>
            <span className="admin-sidebar-group-label">{t(group.label)}</span>
            {group.items.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) => `admin-sidebar-item ${isActive ? 'active' : ''}`}
                >
                  <span className="sb-ic" style={{ '--ic': `var(--hue-${item.hue})` }}><Icon size={17} /></span>
                  <span>{t(item.name)}</span>
                  {item.badge === 'support' && newReports > 0 && (
                    <span className="admin-sidebar-badge tabular" aria-label={t('alap.newAria', { n: newReports })}>{newReports > 99 ? '99+' : newReports}</span>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="admin-sidebar-footer">
        {user && (
          <div className="admin-sidebar-user">
            <span className="admin-sidebar-user-avatar">
              {(user.name || user.username || 'A').slice(0, 1).toUpperCase()}
            </span>
            <div className="admin-sidebar-user-text">
              <strong>{user.name || user.username || 'Admin'}</strong>
              <span>{formatRole(user.role)}</span>
            </div>
          </div>
        )}
        <button type="button" className="admin-sidebar-item as-button" onClick={signOut}>
          <span className="sb-ic"><LogOut size={17} /></span>
          <span>{t('common.logout')}</span>
        </button>
      </div>
    </aside>
  );
};

export default AdminSidebar;
