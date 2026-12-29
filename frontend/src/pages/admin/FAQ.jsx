import React from 'react';
import { Search, Filter, Plus, Edit2, Trash2, HelpCircle } from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './FAQ.css';

const FAQAdmin = () => {
  const faqs = [
    { id: 1, question: 'Berapa jumlah SKS minimal untuk mendaftar PKL?', category: 'Panduan PKL', status: 'Ditampilkan', date: 'Hari ini' },
    { id: 2, question: 'Bagaimana alur penggantian dosen pembimbing TA?', category: 'Pelaksanaan TA', status: 'Ditampilkan', date: 'Hari ini' },
    { id: 3, question: 'Berapa lama batas waktu penyelesaian revisi naskah TA?', category: 'Pelaksanaan TA', status: 'Ditampilkan', date: 'Kemarin' },
    { id: 4, question: 'Bolehkah melaksanakan PKL di instansi milik keluarga?', category: 'Panduan PKL', status: 'Disembunyikan', date: '2 hari lalu' },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header-row">
        <div className="admin-page-header">
          <h2>Manajemen FAQ</h2>
          <p className="subtitle">Kelola daftar pertanyaan yang sering diajukan oleh pengguna sistem.</p>
        </div>
        
        <div className="admin-header-actions">
          <div className="admin-search-input">
            <Search size={16} color="var(--text-muted)" />
            <input type="text" placeholder="Cari pertanyaan..." />
          </div>
          
          <button className="admin-filter-dropdown">
            <Filter size={16} /> Kategori
          </button>
          
          <button className="admin-btn-primary">
            <Plus size={16} /> Tambah FAQ
          </button>
        </div>
      </div>

      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Pertanyaan</th>
              <th>Kategori</th>
              <th>Status</th>
              <th>Terakhir Diperbarui</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {faqs.map((faq) => (
              <tr key={faq.id}>
                <td style={{ maxWidth: '350px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    <HelpCircle size={16} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <span style={{ fontWeight: 500, lineHeight: 1.4 }}>{faq.question}</span>
                  </div>
                </td>
                <td>
                  <span className="faq-category">{faq.category}</span>
                </td>
                <td>
                  {faq.status === 'Ditampilkan' ? (
                     <span className="admin-status-badge success">Ditampilkan</span>
                  ) : (
                     <span className="admin-status-badge warning">Disembunyikan</span>
                  )}
                </td>
                <td style={{ color: 'var(--text-secondary)' }}>{faq.date}</td>
                <td>
                  <div className="admin-table-actions">
                    <button className="action-btn" title="Edit"><Edit2 size={16} /></button>
                    <button className="action-btn delete" title="Hapus"><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default FAQAdmin;
