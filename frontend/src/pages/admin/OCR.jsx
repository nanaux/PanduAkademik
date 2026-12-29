import React, { useState } from 'react';
import { UploadCloud, FileText, CheckCircle, Clock, Search, Copy, RefreshCw } from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './OCR.css';

const OCR = () => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasResult, setHasResult] = useState(true); // default to true for mockup

  const historyDocs = [
    { id: '1', name: 'Pelaksanaan_TA_Mahasiswa_UNP.pdf', date: 'Hari ini', status: 'Selesai', accuracy: '98%' },
    { id: '2', name: 'Buku_Panduan_PKL.pdf', date: 'Kemarin', status: 'Selesai', accuracy: '95%' },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <h2>OCR Engine (Optical Character Recognition)</h2>
        <p className="subtitle">Ekstrak teks dari dokumen pendaftaran atau sertifikat mahasiswa secara otomatis.</p>
      </div>

      <div className="admin-ocr-layout">
        {/* Left Column: Upload */}
        <div className="admin-ocr-upload-section">
          <div className="admin-ocr-dropzone">
            <div className="dropzone-icon">
              <UploadCloud size={32} />
            </div>
            <div className="dropzone-text">
              <h3>Upload Dokumen untuk Proses OCR</h3>
              <p>Drag & drop file PDF, JPG, atau PNG di sini, atau klik untuk memilih file.</p>
              <p style={{ fontSize: '12px', marginTop: '8px' }}>Maks. 5MB per file</p>
            </div>
            <button className="admin-btn-primary" style={{ marginTop: '16px' }}>Pilih File</button>
          </div>
          
          <div className="ocr-list-header">
            <h3>Riwayat Pemrosesan</h3>
            <div className="admin-search-input" style={{ width: '200px' }}>
               <Search size={14} color="var(--text-muted)" />
               <input type="text" placeholder="Cari histori..." style={{ fontSize: '12px' }} />
            </div>
          </div>
          
          <div className="admin-table-container">
            <table className="admin-table text-small">
              <thead>
                <tr>
                  <th>Dokumen</th>
                  <th>Waktu</th>
                  <th>Status</th>
                  <th>Akurasi</th>
                </tr>
              </thead>
              <tbody>
                {historyDocs.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FileText size={14} color="var(--primary)" />
                        <span style={{ fontSize: '13px', fontWeight: '500' }}>{doc.name}</span>
                      </div>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{doc.date}</td>
                    <td>
                      {doc.status === 'Selesai' ? (
                        <span className="admin-status-badge success" style={{ padding: '2px 6px', fontSize: '11px' }}>Selesai</span>
                      ) : (
                        <span className="admin-status-badge danger" style={{ padding: '2px 6px', fontSize: '11px' }}>Gagal</span>
                      )}
                    </td>
                    <td style={{ fontSize: '13px', fontWeight: 'bold' }}>{doc.accuracy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Result Viewer */}
        <div className="admin-ocr-result-section">
          <div className="admin-ocr-result">
            <div className="ocr-result-header">
              <h3><FileText size={16} /> Hasil Ekstraksi (Pelaksanaan_TA_Mahasiswa_UNP.pdf)</h3>
              <div className="admin-header-actions" style={{ gap: '8px' }}>
                <button className="page-btn" title="Proses Ulang"><RefreshCw size={14} /></button>
                <button className="page-btn" title="Copy Text"><Copy size={14} /></button>
              </div>
            </div>
            <div className="ocr-result-body">
              <p>=========================================</p>
              <p>UNIVERSITAS NEGERI PADANG</p>
              <p>PELAKSANAAN TA MAHASISWA</p>
              <p>=========================================</p>
              <br />
              <p>BAB II. PROSES BIMBINGAN TUGAS AKHIR</p>
              <br />
              <p>Pasal 10</p>
              <p>1. Proses bimbingan skripsi dipimpin oleh Dosen Pembimbing Utama dan Dosen Pembimbing Pendamping.</p>
              <p>2. Minimal sesi konsultasi bimbingan adalah sebanyak 8 (delapan) kali sebelum pelaksanaan seminar.</p>
              <p>3. Mahasiswa wajib mencatat seluruh log bimbingan pada sistem informasi akademik yang tersedia.</p>
              <br />
              <p>Pasal 11: Validasi Naskah</p>
              <p>Naskah Tugas Akhir harus disetujui minimal 1 minggu sebelum jadwal ujian yang disepakati.</p>
              <br />
              <p>[Metadata: chunk_143]</p>
              <p>--- End of Document ---</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OCR;
