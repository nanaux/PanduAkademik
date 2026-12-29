import React from 'react';
import { ShieldCheck, ShieldAlert, XCircle, Search, Filter, AlertCircle } from 'lucide-react';
import '../../components/layout/AdminTable.css';

const Validasi = () => {
  const documents = [
    { id: '1', name: 'Pelaksanaan TA Mahasiswa UNP', version: 'V.3', source: 'Fakultas Teknik', validUntil: 'Des 2027', date: 'Hari ini', status: 'Menunggu' },
    { id: '2', name: 'Buku Panduan PKL', version: 'V.2', source: 'Universitas', validUntil: 'Selamanya', date: 'Kemarin', status: 'Menunggu' },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header-row">
        <div className="admin-page-header">
          <h2>Validasi Dokumen</h2>
          <p className="subtitle">Periksa dan validasi dokumen baru sebelum di-index oleh sistem RAG JANGKAR.</p>
        </div>
        
        <div className="admin-header-actions">
          <div className="admin-search-input">
            <Search size={16} color="var(--text-muted)" />
            <input type="text" placeholder="Cari antrean validasi..." />
          </div>
          <button className="admin-filter-dropdown">
            <Filter size={16} /> Filter
          </button>
        </div>
      </div>

      <div style={{ backgroundColor: 'rgba(197, 138, 0, 0.1)', border: '1px solid var(--warning)', borderRadius: 'var(--radius-md)', padding: 'var(--space-12)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 'var(--space-20)' }}>
        <AlertCircle size={20} color="var(--warning)" />
        <span style={{ fontSize: '14px', color: 'var(--warning)', fontWeight: 500 }}>Terdapat 2 dokumen yang menunggu validasi Anda untuk masuk ke database RAG.</span>
      </div>

      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Nama Dokumen</th>
              <th>Versi</th>
              <th>Sumber</th>
              <th>Masa Berlaku</th>
              <th>Diajukan</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id}>
                <td><strong>{doc.name}</strong></td>
                <td>{doc.version}</td>
                <td>{doc.source}</td>
                <td>{doc.validUntil}</td>
                <td>{doc.date}</td>
                <td>
                  {doc.status === 'Menunggu' ? (
                     <span className="admin-status-badge warning">Menunggu Validasi</span>
                  ) : (
                     <span className="admin-status-badge danger">Ditolak</span>
                  )}
                </td>
                <td>
                  {doc.status === 'Menunggu' ? (
                     <div style={{ display: 'flex', gap: '8px' }}>
                       <button className="admin-btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => alert('Validation Review Modal Open...')}>
                         <ShieldCheck size={14} style={{ marginRight: '4px' }}/> Periksa
                       </button>
                     </div>
                  ) : (
                     <button className="action-btn"><Search size={14}/></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Validasi;
