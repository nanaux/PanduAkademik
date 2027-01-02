import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import PageLoading from './components/common/PageLoading';

/* Existing Workspace Imports */
import MainLayout from './components/layout/MainLayout';
import Landing from './pages/Landing';
import Login from './pages/Login';
const Dashboard = lazy(() => import('./pages/Dashboard'));
import Assistant from './pages/Assistant';
const Documents = lazy(() => import('./pages/Documents'));
const DocumentDetail = lazy(() => import('./pages/DocumentDetail'));
const SourceDetail = lazy(() => import('./pages/SourceDetail'));
const OCR = lazy(() => import('./pages/OCR'));
const FAQ = lazy(() => import('./pages/FAQ'));
const Help = lazy(() => import('./pages/Help'));
const Settings = lazy(() => import('./pages/Settings'));
const History = lazy(() => import('./pages/History'));
import InfoKampus from './pages/InfoKampus';
const DevicePreview = lazy(() => import('./pages/DevicePreview'));

/* Admin Imports */
import AdminLayout from './components/layout/AdminLayout';
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminRegistri = lazy(() => import('./pages/admin/Registri'));
const AdminValidasi = lazy(() => import('./pages/admin/Validasi'));
const AdminEvaluasi = lazy(() => import('./pages/admin/Evaluasi'));
const AdminOCR = lazy(() => import('./pages/admin/OCR'));
const AdminFAQ = lazy(() => import('./pages/admin/FAQ'));
const AdminPengaturan = lazy(() => import('./pages/admin/Pengaturan'));
const AdminInfoKampus = lazy(() => import('./pages/admin/InfoKampus'));
const AdminLaporan = lazy(() => import('./pages/admin/Laporan'));
const AdminActivityLog = lazy(() => import('./pages/admin/ActivityLog'));
const AdminMultiAdmin = lazy(() => import('./pages/admin/MultiAdmin'));

// Legacy SIAKAD Imports (Kept for safe routing if referenced elsewhere)
import NotFound from './pages/NotFound';
const Privacy = lazy(() => import('./pages/Privacy'));

/* Halaman jarang dibuka (admin, OCR, dokumen, ...) dimuat terpisah supaya pembukaan pertama lebih ringan. */

function App() {
  return (
    <Suspense fallback={<PageLoading />}>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      {/* Mode demo: Pandu di bingkai Android, iPhone, tablet, Windows, Mac sekaligus */}
      <Route path="/demo" element={<DevicePreview />} />
      <Route path="/privasi" element={<Privacy />} />
      <Route path="/privacy" element={<Privacy />} />
      
      {/* Student Workspace routes with main layout sidebar */}
      <Route element={<MainLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/assistant" element={<Assistant />} />
        <Route path="/documents" element={<Documents />} />
        <Route path="/document/:id" element={<DocumentDetail />} />
        <Route path="/source/:id" element={<SourceDetail />} />
        <Route path="/ocr" element={<OCR />} />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/help" element={<Help />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/riwayat" element={<History />} />
        <Route path="/info" element={<InfoKampus />} />
      </Route>

      {/* Admin Panel routes */}
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        {/* Core Pandu RAG Admin Routes */}
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="aktivitas" element={<AdminActivityLog />} />
        <Route path="log-aktivitas" element={<AdminActivityLog />} />
        <Route path="activity-log" element={<AdminActivityLog />} />
        <Route path="log" element={<AdminActivityLog />} />
        <Route path="activity" element={<AdminActivityLog />} />
        <Route path="logs" element={<AdminActivityLog />} />
        <Route path="registri" element={<AdminRegistri />} />
        <Route path="ocr" element={<AdminOCR />} />
        <Route path="validasi" element={<AdminValidasi />} />
        <Route path="evaluasi" element={<AdminEvaluasi />} />
        <Route path="analytics" element={<AdminEvaluasi />} />
        <Route path="multi-admin" element={<AdminMultiAdmin />} />
        <Route path="faq" element={<AdminFAQ />} />
        <Route path="pengaturan" element={<AdminPengaturan />} />
        <Route path="info" element={<AdminInfoKampus />} />
        <Route path="laporan" element={<AdminLaporan />} />
        
        {/* Halaman templat lama (data contoh, tombol tidak berfungsi, tidak ada di menu): dialihkan ke Dashboard */}
        {['mahasiswa', 'dokumen', 'proposal', 'bimbingan'].map((legacy) => (
          <Route key={legacy} path={legacy} element={<Navigate to="/admin/dashboard" replace />} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
      {/* Alamat tidak dikenal -> halaman 404 */}
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}

export default App;
