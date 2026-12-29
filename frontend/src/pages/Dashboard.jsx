import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import TopHeader from '../components/layout/TopHeader';
import DocumentCard from '../components/document/DocumentCard';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import { documents } from '../data/documents';
import './dashboard.css';

const Dashboard = () => {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/assistant?q=${encodeURIComponent(query)}`);
    }
  };

  const suggestedQuestions = [
    "Apa persyaratan tugas akhir?",
    "Bagaimana prosedur PKL?",
    "Apa syarat yudisium?",
    "Kapan jadwal wisuda?"
  ];

  return (
    <div className="dashboard-page">
      <TopHeader title="Selamat datang di JANGKAR" />

      <div className="dashboard-content">
        <p className="dashboard-intro">
          Temukan informasi akademik dari dokumen resmi kampus.
        </p>

        <section className="dashboard-main-section">
          <Card padding="lg" className="primary-question-card">
            <h2 className="question-card-title">Apa yang ingin kamu tanyakan?</h2>
            
            <form onSubmit={handleSearch} className="question-form">
              <textarea
                className="question-textarea"
                placeholder="Tanyakan sesuatu tentang layanan atau aturan akademik..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                rows={4}
              />
              <div className="form-actions">
                <Button type="submit" size="md" disabled={!query.trim()}>
                  Tanyakan
                </Button>
              </div>
            </form>
          </Card>
        </section>

        <section className="dashboard-suggestions">
          <h3 className="section-subtitle">Pertanyaan yang sering diajukan</h3>
          <div className="suggestions-grid">
            {suggestedQuestions.map((q, idx) => (
              <Card 
                key={idx} 
                className="suggestion-card" 
                onClick={() => navigate(`/assistant?q=${encodeURIComponent(q)}`)}
                padding="md"
              >
                {q}
              </Card>
            ))}
          </div>
        </section>

        <section className="dashboard-docs-section">
          <h3 className="section-subtitle">Dokumen Resmi</h3>
          <div className="docs-grid">
            {documents.slice(0, 3).map(doc => (
              <DocumentCard key={doc.id} document={doc} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default Dashboard;
