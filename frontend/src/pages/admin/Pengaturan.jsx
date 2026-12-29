import React, { useState } from 'react';
import { User, Shield, Bell, AppWindow, Save } from 'lucide-react';
import './Pengaturan.css';

const Pengaturan = () => {
  const [activeTab, setActiveTab] = useState('profil');

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <h2>Pengaturan</h2>
        <p className="subtitle">Kelola profil admin dan preferensi sistem JANGKAR.</p>
      </div>

      <div className="settings-layout">
        {/* Navigation Sidebar */}
        <div className="settings-nav">
          <button 
            className={`settings-nav-item ${activeTab === 'profil' ? 'active' : ''}`}
            onClick={() => setActiveTab('profil')}
          >
            <User size={18} /> Profil Admin
          </button>
          <button 
            className={`settings-nav-item ${activeTab === 'akun' ? 'active' : ''}`}
            onClick={() => setActiveTab('akun')}
          >
            <Shield size={18} /> Keamanan Akun
          </button>
          <button 
            className={`settings-nav-item ${activeTab === 'notif' ? 'active' : ''}`}
            onClick={() => setActiveTab('notif')}
          >
            <Bell size={18} /> Notifikasi
          </button>
          <button 
            className={`settings-nav-item ${activeTab === 'sistem' ? 'active' : ''}`}
            onClick={() => setActiveTab('sistem')}
          >
            <AppWindow size={18} /> Preferensi Sistem
          </button>
        </div>

        {/* Content Area */}
        <div className="settings-content">
          {activeTab === 'profil' && (
            <div className="settings-content-card fadeIn">
              <div className="settings-card-header">
                <h3>Informasi Profil</h3>
                <p>Perbarui foto dan detail personal Anda di sini.</p>
              </div>
              <div className="settings-card-body">
                <div className="profile-avatar-upload">
                  <div className="avatar-preview">AD</div>
                  <div className="upload-actions">
                    <button className="admin-btn-primary" style={{ padding: '6px 12px', fontSize: '13px' }}>Ubah Foto</button>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Maksimum ukuran 2MB (JPG, PNG)</span>
                  </div>
                </div>

                <div className="form-group">
                  <label>Nama Lengkap</label>
                  <input type="text" className="form-input" defaultValue="Admin" />
                </div>
                <div className="form-group">
                  <label>Email Utama</label>
                  <input type="email" className="form-input" defaultValue="admin@jangkar.unp.ac.id" />
                </div>
                <div className="form-group">
                  <label>Unit / Fakultas</label>
                  <input type="text" className="form-input" defaultValue="Fakultas Teknik" />
                </div>
              </div>
              <div className="settings-footer">
                <button className="admin-btn-primary"><Save size={16} /> Simpan Perubahan</button>
              </div>
            </div>
          )}

          {activeTab === 'sistem' && (
            <div className="settings-content-card fadeIn">
              <div className="settings-card-header">
                <h3>Preferensi Sistem JANGKAR</h3>
                <p>Atur fungsi antarmuka dan pengelolaan dokumen RAG.</p>
              </div>
              <div className="settings-card-body">
                 <div className="setting-item-row">
                   <div className="setting-info">
                     <h4>Notifikasi Validasi Dokumen Baru</h4>
                     <p>Peringatan saat ada dokumen masuk antrean Registri.</p>
                   </div>
                   {/* Mock Toggle - On */}
                   <div style={{ width: '40px', height: '22px', backgroundColor: 'var(--success)', borderRadius: '20px', position: 'relative', cursor: 'pointer' }}>
                     <div style={{ width: '18px', height: '18px', backgroundColor: 'white', borderRadius: '50%', position: 'absolute', top: '2px', right: '2px' }}></div>
                   </div>
                 </div>

                 <div className="setting-item-row">
                   <div className="setting-info">
                     <h4>Pengingat Kedaluwarsa Dokumen</h4>
                     <p>Kirim notifikasi H-30 sebelum dokumen mencapai batas tanggal.</p>
                   </div>
                   {/* Mock Toggle - On */}
                   <div style={{ width: '40px', height: '22px', backgroundColor: 'var(--success)', borderRadius: '20px', position: 'relative', cursor: 'pointer' }}>
                     <div style={{ width: '18px', height: '18px', backgroundColor: 'white', borderRadius: '50%', position: 'absolute', top: '2px', right: '2px' }}></div>
                   </div>
                 </div>
              </div>
              <div className="settings-footer">
                <button className="admin-btn-primary"><Save size={16} /> Simpan Pengaturan</button>
              </div>
            </div>
          )}

          {(activeTab === 'akun' || activeTab === 'notif') && (
            <div className="settings-content-card fadeIn">
              <div className="settings-card-body" style={{ alignItems: 'center', padding: '40px' }}>
                <p style={{ color: 'var(--text-muted)' }}>Opsi {activeTab === 'akun' ? 'Keamanan Akun' : 'Notifikasi'} dalam tahap pengembangan.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Pengaturan;
