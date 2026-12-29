import React from 'react';
import { useLocation } from 'react-router-dom';
import { Bell, ChevronDown } from 'lucide-react';
import './AdminHeader.css';

const AdminHeader = () => {
  const location = useLocation();
  
  // Create a title based on route
  const getPageTitle = () => {
    const path = location.pathname;
    if (path.includes('/dashboard')) return 'Dashboard Overview';
    if (path.includes('/mahasiswa')) return 'Data Mahasiswa';
    if (path.includes('/dokumen')) return 'Dokumen Resmi';
    if (path.includes('/ocr')) return 'OCR Dokumen';
    if (path.includes('/proposal')) return 'Proposal & Tugas Akhir';
    if (path.includes('/bimbingan')) return 'Monitoring Bimbingan';
    if (path.includes('/faq')) return 'Manajemen FAQ';
    if (path.includes('/pengaturan')) return 'Pengaturan Sistem';
    return 'Admin Control Panel';
  };

  return (
    <header className="admin-header">
      <h1 className="admin-header-title">{getPageTitle()}</h1>
      
      <div className="admin-header-actions">
        <button className="admin-header-notification">
          <Bell size={20} />
          <span className="admin-notification-badge"></span>
        </button>
        
        <div className="admin-header-profile">
          <div className="admin-profile-avatar">AD</div>
          <div className="admin-profile-info">
            <span className="admin-profile-name">Admin</span>
          </div>
          <ChevronDown size={16} color="var(--text-secondary)" />
        </div>
      </div>
    </header>
  );
};

export default AdminHeader;
