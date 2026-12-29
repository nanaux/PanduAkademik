import React from 'react';
import { CheckCircle, Clock, AlertTriangle, HelpCircle, FileText, UploadCloud, Eye, ShieldAlert } from 'lucide-react';
import './Dashboard.css';
import '../../components/layout/AdminTable.css';

const Dashboard = () => {
  const stats = [
    { title: 'Dokumen Terverifikasi', value: '2', icon: <CheckCircle size={24} />, bg: 'rgba(22, 132, 91, 0.15)', color: 'var(--success)' },
    { title: 'Menunggu Validasi', value: '2', icon: <Clock size={24} />, bg: 'rgba(197, 138, 0, 0.15)', color: 'var(--warning)' },
    { title: 'Akan Kedaluwarsa', value: '0', icon: <AlertTriangle size={24} />, bg: 'rgba(214, 69, 69, 0.15)', color: 'var(--danger)' },
    { title: 'Pertanyaan Evaluasi', value: '0', icon: <HelpCircle size={24} />, bg: 'var(--primary-light)', color: 'var(--primary)' },
  ];

  const recentActivity = [
    { id: 1, action: 'Ekstraksi OCR Pelaksanaan TA Mahasiswa UNP selesai', user: 'JANGKAR Engine', time: 'Hari ini', status: 'Selesai' },
    { id: 2, action: 'Pelaksanaan TA Mahasiswa UNP berhasil diverifikasi', user: 'Admin', time: 'Hari ini', status: 'Terverifikasi' },
    { id: 3, action: 'Ekstraksi OCR Buku Panduan PKL selesai', user: 'JANGKAR Engine', time: 'Kemarin', status: 'Selesai' },
    { id: 4, action: 'Buku Panduan PKL berhasil diverifikasi', user: 'Admin', time: '2 hari lalu', status: 'Terverifikasi' },
  ];

  const attentionDocs = [
    { id: 1, name: 'Pelaksanaan TA Mahasiswa UNP (V.3)', status: 'Menunggu Validasi', validUntil: 'Des 2027', lastUpdate: 'Hari ini' },
    { id: 2, name: 'Buku Panduan PKL (V.2)', status: 'Menunggu Validasi', validUntil: 'Selamanya', lastUpdate: 'Kemarin' },
  ];

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Terverifikasi':
      case 'Selesai': 
        return <span className="admin-status-badge success">{status}</span>;
      case 'Menunggu Validasi':
      case 'Diperbarui': 
        return <span className="admin-status-badge warning">{status}</span>;
      case 'Kedaluwarsa': 
        return <span className="admin-status-badge danger">{status}</span>;
      default: return null;
    }
  };

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h2>Dashboard Overview</h2>
          <p className="subtitle">Ringkasan aktivitas dan status sistem JANGKAR.</p>
        </div>
      </div>

      <div className="admin-stat-grid">
        {stats.map((stat, idx) => (
          <div className="admin-stat-card" key={idx}>
            <div className="admin-stat-icon" style={{ backgroundColor: stat.bg, color: stat.color }}>
              {stat.icon}
            </div>
            <div className="admin-stat-content">
              <h3>{stat.value}</h3>
              <p>{stat.title}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="admin-dashboard-two-col">
        <div className="admin-dashboard-card chart-card">
          <div className="card-header">
            <h3>Status Dokumen Registri</h3>
          </div>
          <div className="card-body">
            <div className="placeholder-chart">
              {/* CSS Only Chart Representation */}
              <div className="chart-bars">
                {[{h: 50, l: 'Terverifikasi', c: 'var(--success)'}, {h: 50, l: 'Menunggu', c: 'var(--warning)'}, {h: 0, l: 'Kedaluwarsa', c: 'var(--danger)'}, {h: 0, l: 'Dicabut', c: 'var(--text-muted)'}].map((data, i) => (
                  <div key={i} className="bar-wrapper" style={{ width: '20%' }}>
                    <div className="bar" style={{ height: `${data.h}%`, backgroundColor: data.c }}></div>
                    <span className="bar-label" style={{ textAlign: 'center' }}>{data.l}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="admin-dashboard-card">
          <div className="card-header">
            <h3>Aktivitas Terbaru</h3>
          </div>
          <div className="card-body no-padding">
            <ul className="admin-activity-list">
              {recentActivity.map((act) => (
                <li key={act.id} className="admin-activity-item">
                  <div className="activity-details">
                    <h4 style={{ lineHeight: 1.4 }}>{act.action}</h4>
                    <p>{act.user} • {act.time}</p>
                  </div>
                  <div className="activity-status" style={{ flexShrink: 0 }}>
                    {getStatusBadge(act.status)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      
      <div className="admin-dashboard-card" style={{ marginTop: 'var(--space-20)' }}>
         <div className="card-header">
            <h3>Dokumen yang Memerlukan Perhatian</h3>
         </div>
         <div className="card-body no-padding">
            <table className="admin-table">
               <thead>
                  <tr>
                     <th>Nama Dokumen</th>
                     <th>Status</th>
                     <th>Masa Berlaku</th>
                     <th>Terakhir Diperbarui</th>
                     <th>Aksi</th>
                  </tr>
               </thead>
               <tbody>
                  {attentionDocs.map(doc => (
                     <tr key={doc.id}>
                        <td style={{ fontWeight: 500 }}>{doc.name}</td>
                        <td>{getStatusBadge(doc.status)}</td>
                        <td>{doc.validUntil}</td>
                        <td>{doc.lastUpdate}</td>
                        <td>
                           {doc.status === 'Terverifikasi' && <button className="admin-btn-primary" style={{ padding: '6px 12px', fontSize: '13px', backgroundColor: 'var(--surface)', color: 'var(--secondary)', border: '1px solid var(--border)' }}><Eye size={14} style={{marginRight: '6px'}}/> Lihat</button>}
                           {doc.status === 'Menunggu Validasi' && <button className="admin-btn-primary" style={{ padding: '6px 12px', fontSize: '13px' }}><ShieldAlert size={14} style={{marginRight: '6px'}}/> Validasi</button>}
                           {doc.status === 'Kedaluwarsa' && <button className="admin-btn-primary" style={{ padding: '6px 12px', fontSize: '13px', backgroundColor: 'var(--secondary-light)', color: 'var(--secondary)' }}>Arsipkan</button>}
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>
      </div>
    </div>
  );
};

export default Dashboard;
