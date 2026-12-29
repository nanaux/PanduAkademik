import React, { useState } from 'react';
import { Search, Filter, Upload, Edit2, Archive, Eye, ShieldAlert, X, FileText, Info } from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './Registri.css';

const Registri = () => {
  const [modalType, setModalType] = useState(null); // 'tambah' | 'detail' | null
  const [selectedDoc, setSelectedDoc] = useState(null);

  const mockDocuments = [
    { id: '1', name: 'Pelaksanaan TA Mahasiswa UNP', category: 'Tugas Akhir', version: 'V.2', year: '2023', validUntil: '2026', status: 'Terverifikasi', origin: 'Fakultas Teknik', updated: 'Hari ini' },
    { id: '2', name: 'Buku Panduan PKL', category: 'PKL', version: 'V.1', year: '2024', validUntil: 'Selamanya', status: 'Terverifikasi', origin: 'Universitas', updated: '2 Hari lalu' },
  ];

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Terverifikasi': return <span className="admin-status-badge success">{status}</span>;
      case 'Menunggu Validasi': return <span className="admin-status-badge warning">{status}</span>;
      case 'Kedaluwarsa': return <span className="admin-status-badge danger">{status}</span>;
      case 'Dicabut': return <span className="admin-status-badge" style={{ backgroundColor: 'var(--secondary-light)', color: 'var(--text-secondary)' }}>{status}</span>;
      default: return null;
    }
  };

  const openDetail = (doc) => {
    setSelectedDoc(doc);
    setModalType('detail');
  };

  const closeModal = () => {
    setModalType(null);
    setSelectedDoc(null);
  };

  return (
    <div className="admin-page-container">
      {/* Tambah/Edit Modal */}
      {modalType === 'tambah' && (
        <div className="registri-modal-overlay" onClick={closeModal}>
          <div className="registri-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Tambah Dokumen Registri</h3>
              <button className="close-btn" onClick={closeModal}><X size={20}/></button>
            </div>
            <div className="registri-modal-body">
              <div className="doc-info-notice">
                <Info size={16} />
                Dokumen yang digunakan sebagai sumber jawaban sistem AI harus berstatus Terverifikasi.
              </div>
              <div className="registri-form-grid">
                <div className="form-group">
                  <label>Nama Dokumen *</label>
                  <input type="text" className="form-input" placeholder="Masukkan nama resmi dokumen" />
                </div>
                <div className="form-group">
                  <label>Kategori</label>
                  <select className="form-input">
                    <option>Pedoman</option>
                    <option>Tugas Akhir</option>
                    <option>PKL / Magang</option>
                    <option>SOP</option>
                    <option>Peraturan</option>
                    <option>Pengumuman / Informasi</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Nomor Dokumen</label>
                  <input type="text" className="form-input" placeholder="Contoh: UNP/PED/01" />
                </div>
                <div className="form-group">
                  <label>Versi</label>
                  <input type="text" className="form-input" placeholder="Contoh: V.1" />
                </div>
                <div className="form-group">
                  <label>Tahun Terbit *</label>
                  <input type="number" className="form-input" placeholder="2026" />
                </div>
                <div className="form-group">
                  <label>Status Dokumen</label>
                  <select className="form-input">
                    <option>Menunggu Validasi</option>
                    <option>Terverifikasi</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Tanggal Berlaku</label>
                  <input type="date" className="form-input" />
                </div>
                <div className="form-group">
                  <label>Tanggal Berakhir (Masa Berlaku)</label>
                  <input type="date" className="form-input" />
                </div>
                <div className="form-group full-width">
                  <label>Unggah File Dokumen (.pdf, max 10MB) *</label>
                  <div className="file-upload-area">
                    <Upload size={32} color="var(--text-muted)" style={{ margin: '0 auto 8px auto' }}/>
                    <p style={{ margin: 0, fontSize: '14px', fontWeight: 500 }}>Klik untuk memilih file PDF atau seret file ke sini</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
               <button className="admin-btn-primary" style={{ backgroundColor: 'var(--surface)', color: 'var(--text-primary)', border: '1px solid var(--border)' }} onClick={closeModal}>Batal</button>
               <button className="admin-btn-primary" onClick={() => { alert('Dokumen berhasil ditambahkan ke registri!'); closeModal(); }}>Simpan Dokumen</button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Dokumen Modal */}
      {modalType === 'detail' && selectedDoc && (
        <div className="registri-modal-overlay" onClick={closeModal}>
          <div className="registri-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Detail Dokumen Resmi</h3>
              <button className="close-btn" onClick={closeModal}><X size={20}/></button>
            </div>
            <div className="registri-modal-body">
              <div className="modal-info-grid">
                <div className="info-group full-width">
                  <label>Nama Dokumen</label>
                  <p className="highlight-text">{selectedDoc.name}</p>
                </div>
                <div className="info-group">
                  <label>Kategori & Versi</label>
                  <p>{selectedDoc.category} - {selectedDoc.version}</p>
                </div>
                <div className="info-group">
                  <label>Status Keabsahan</label>
                  <p>{getStatusBadge(selectedDoc.status)}</p>
                </div>
                <div className="info-group">
                  <label>Asal / Sumber</label>
                  <p>{selectedDoc.origin}</p>
                </div>
                <div className="info-group">
                  <label>Masa Berlaku</label>
                  <p>{selectedDoc.year} s/d {selectedDoc.validUntil}</p>
                </div>
                
                {/* Mock PDF Preview */}
                <div className="mock-pdf-preview" style={{ marginTop: '20px' }}>
                  <div className="preview-content">
                    <h1 style={{ textAlign: 'center', fontSize: '14px', marginBottom: '10px' }}>{selectedDoc.name.toUpperCase()}</h1>
                    <p style={{ textAlign: 'center' }}>UNIVERSITAS NEGERI PADANG</p>
                    <hr style={{ margin: '10px 0' }}/>
                    <p>Bab I. Pendahuluan</p>
                    <p>Dokumen ini mengatur tentang pedoman akademik yang berlaku di lingkungan universitas...</p>
                    <br/>
                    <p>Pasal 1. Ketentuan Umum</p>
                    <p>1. Mahasiswa adalah peserta didik yang terdaftar secara sah.</p>
                    <p>2. Dosen Pembimbing adalah tenaga pendidik yang bertugas mengarahkan mahasiswa.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
               <button className="admin-btn-primary" style={{ backgroundColor: 'var(--surface)', color: 'var(--text-primary)', border: '1px solid var(--border)' }} onClick={closeModal}>Tutup</button>
               {selectedDoc.status === 'Menunggu Validasi' && (
                 <button className="admin-btn-primary" style={{ backgroundColor: 'var(--success)' }} onClick={() => { alert('Tervalidasi!'); closeModal(); }}>
                   <ShieldAlert size={16} style={{marginRight: '6px'}}/> Validasi Dokumen
                 </button>
               )}
               <button className="admin-btn-primary" style={{ backgroundColor: 'var(--surface)', color: 'var(--primary)', border: '1px solid var(--primary)' }}>
                 Lihat PDF Utuh
               </button>
               <button className="admin-btn-primary" style={{ backgroundColor: 'var(--primary)' }}>
                 <Edit2 size={16} style={{marginRight: '6px'}}/> Edit
               </button>
            </div>
          </div>
        </div>
      )}

      <div className="admin-page-header-row">
        <div className="admin-page-header">
          <h2>Registri Dokumen</h2>
          <p className="subtitle">Kelola master data dokumen resmi yang menjadi sumber informasi dan referensi pengetahuan JANGKAR AI.</p>
        </div>
        
        <div className="admin-header-actions">
          <div className="admin-search-input">
            <Search size={16} color="var(--text-muted)" />
            <input type="text" placeholder="Cari nama dokumen..." />
          </div>
          <button className="admin-filter-dropdown">
            <Filter size={16} /> Filter Status
          </button>
          <button className="admin-btn-primary" onClick={() => setModalType('tambah')}>
            <Upload size={16} style={{marginRight: '4px'}}/> Tambah Dokumen
          </button>
        </div>
      </div>

      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Dokumen Resmi</th>
              <th>Kategori</th>
              <th>Versi & Tahun</th>
              <th>Masa Berlaku</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {mockDocuments.map((doc) => (
              <tr key={doc.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                     <FileText size={16} color="var(--primary)" style={{ flexShrink: 0 }} />
                     <strong style={{ fontSize: '13px', lineHeight: 1.4 }}>{doc.name}</strong>
                  </div>
                </td>
                <td>{doc.category}</td>
                <td>
                  <div style={{ fontSize: '12px', fontWeight: 600 }}>{doc.version}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{doc.year}</div>
                </td>
                <td style={{ fontSize: '13px' }}>{doc.validUntil}</td>
                <td>{getStatusBadge(doc.status)}</td>
                <td>
                  <div className="admin-table-actions">
                    <button className="action-btn" title="Lihat Detail" onClick={() => openDetail(doc)}><Eye size={16} /></button>
                    <button className="action-btn" title="Edit Metadata"><Edit2 size={16} /></button>
                    {doc.status !== 'Kedaluwarsa' && doc.status !== 'Dicabut' && (
                       <button className="action-btn" title="Arsipkan / Cabut Dokumen"><Archive size={16} /></button>
                    )}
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

export default Registri;
