import React, { Suspense, useEffect, useRef, useState } from 'react';
import PageLoading from '../common/PageLoading';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { auth } from '../../api/client';
import AdminSidebar from './AdminSidebar';
import AdminHeader from './AdminHeader';
import useResponsiveTables from './useResponsiveTables';
import { canAccessAdminPath } from './adminAccess';
import './AdminLayout.css';
import './admin-theme.css';
import './admin-theme-pages.css';

/* Nama halaman (segmen setelah /admin) dipakai tema untuk memberi warna banner tiap halaman. */
const PAGE_KEYS = { 'log-aktivitas': 'aktivitas', 'activity-log': 'aktivitas', log: 'aktivitas' };

const AdminLayout = () => {
  const { pathname } = useLocation();
  // Menu samping di layar kecil: terbuka hanya untuk halaman tempat dibuka, jadi otomatis tertutup saat pindah halaman.
  const mainRef = useRef(null);
  useResponsiveTables(mainRef);
  const [openAt, setOpenAt] = useState(null);
  const navOpen = openAt === pathname;
  const setNavOpen = (v) => setOpenAt(v ? pathname : null);
  useEffect(() => {
    if (!navOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpenAt(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);
  const seg = pathname.split('/')[2] || 'dashboard';
  const page = PAGE_KEYS[seg] || seg;
  // Panel admin hanya untuk akun ber-role admin; mahasiswa diarahkan ke ruang mahasiswa.
  if (!auth.token) return <Navigate to="/login?next=/admin/dashboard" replace />;
  if (!auth.isAdmin) return <Navigate to="/dashboard" replace />;
  // Halaman yang bukan hak peran ini dialihkan ke Dashboard (server juga menolaknya).
  if (!canAccessAdminPath(pathname)) return <Navigate to="/admin/dashboard" replace />;
  return (
    <div className="admin-app-layout">
      <AdminSidebar open={navOpen} onNavigate={() => setNavOpen(false)} />
      {navOpen && <div className="admin-nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <div className="admin-main-scrollable-area" data-page={page} ref={mainRef}>
        <AdminHeader onMenu={() => setNavOpen(true)} navOpen={navOpen} />
        <main className="admin-main-content-container">
          <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
