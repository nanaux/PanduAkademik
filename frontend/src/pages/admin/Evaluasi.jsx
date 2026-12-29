import React from 'react';
import { Target, Search, Filter, AlertTriangle, FileText, BarChart4 } from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './Evaluasi.css';

const Evaluasi = () => {
  const metrics = [
    { title: 'Akurasi Jawaban', value: '85%', target: 'Target ≥ 85%', status: 'success' },
    { title: 'Akurasi Sitasi', value: '92%', target: 'Target ≥ 90%', status: 'success' },
    { title: 'Akurasi Penolakan', value: '94%', target: 'Target ≥ 90%', status: 'success' },
    { title: 'Faithfulness RAGAS', value: '0.87', target: 'Target ≥ 0.85', status: 'success' },
  ];

  const questions = [
    { id: 'Q-01', query: 'Apa saja syarat minimal SKS untuk mendaftar PKL?', category: 'Panduan PKL', result: 'Benar', status: 'Selesai' },
    { id: 'Q-02', query: 'Berapa kali minimal bimbingan sebelum seminar TA?', category: 'Pelaksanaan TA', result: 'Benar', status: 'Selesai' },
    { id: 'Q-03', query: 'Bolehkah mahasiswa PKL di kampus sendiri?', category: 'Panduan PKL', result: 'Salah', status: 'Perlu Review' },
    { id: 'Q-04', query: 'Siapa yang memvalidasi naskah laporan Tugas Akhir?', category: 'Pelaksanaan TA', result: 'Benar', status: 'Selesai' },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <h2>Evaluasi Sistem RAG</h2>
        <p className="subtitle">Pantau metrik kualitas, akurasi jawaban AI, dan kesehatan retrieval model JANGKAR.</p>
      </div>

      <div className="evaluasi-metrics-grid">
        {metrics.map((m, i) => (
          <div className="evaluasi-metric-card" key={i}>
            <h3>{m.title}</h3>
            <div className={`metric-value ${m.status}`}>{m.value}</div>
            <div className="metric-target"><Target size={14} style={{ marginRight: '4px' }}/> {m.target}</div>
          </div>
        ))}
      </div>

      <div className="admin-dashboard-two-col" style={{ marginTop: 'var(--space-20)', marginBottom: 'var(--space-24)' }}>
         <div className="admin-dashboard-card">
            <div className="card-header">
               <h3><BarChart4 size={18} style={{marginRight: '8px', verticalAlign: 'text-bottom'}}/> Performa Sistem Real-time</h3>
            </div>
            <div className="card-body">
               <div className="perf-grid">
                  <div className="perf-item">
                     <span className="perf-label">Response Time</span>
                     <strong className="perf-val">2.8 detik</strong>
                  </div>
                  <div className="perf-item">
                     <span className="perf-label">Hallucination Rate</span>
                     <strong className="perf-val" style={{ color: 'var(--success)' }}>2.1%</strong>
                  </div>
                  <div className="perf-item">
                     <span className="perf-label">Answer Relevancy</span>
                     <strong className="perf-val">0.89</strong>
                  </div>
                  <div className="perf-item">
                     <span className="perf-label">Context Recall</span>
                     <strong className="perf-val">0.84</strong>
                  </div>
               </div>
            </div>
         </div>
      </div>

      <div className="admin-page-header-row">
        <div className="admin-page-header">
          <h3>Set Pertanyaan Evaluasi Model</h3>
        </div>
        
        <div className="admin-header-actions">
          <div className="admin-search-input">
            <Search size={16} color="var(--text-muted)" />
            <input type="text" placeholder="Cari pertanyaan..." />
          </div>
          <button className="admin-filter-dropdown">
            <Filter size={16} /> Kategori
          </button>
        </div>
      </div>

      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Pertanyaan Pengujian</th>
              <th>Kategori</th>
              <th>Hasil Sistem</th>
              <th>Status QA</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {questions.map((q) => (
              <tr key={q.id}>
                <td style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{q.id}</td>
                <td style={{ fontWeight: 500, maxWidth: '250px' }}>{q.query}</td>
                <td>{q.category}</td>
                <td>
                    {q.result.includes('Benar') ? (
                       <span style={{ color: 'var(--success)', fontWeight: 600 }}>{q.result}</span>
                    ) : (
                       <span style={{ color: 'var(--danger)', fontWeight: 600 }}>{q.result}</span>
                    )}
                </td>
                <td>
                  {q.status === 'Selesai' ? (
                     <span className="admin-status-badge success">Selesai</span>
                  ) : (
                     <span className="admin-status-badge warning">Perlu Review</span>
                  )}
                </td>
                <td>
                   <button className="admin-btn-primary" style={{ padding: '6px 12px', fontSize: '12px', backgroundColor: 'var(--surface)', color: 'var(--primary)', border: '1px solid var(--border)' }}>
                     Lihat Detail
                   </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Evaluasi;
