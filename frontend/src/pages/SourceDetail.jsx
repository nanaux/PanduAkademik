import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FileText, ArrowLeft, ExternalLink } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import Button from '../components/common/Button';
import Card from '../components/common/Card';
import StatusBadge from '../components/common/StatusBadge';
import { documents } from '../data/documents';
import { initialConversations } from '../data/conversations';
import './SourceDetail.css';

const SourceDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  
  // Find document
  const doc = documents.find(d => d.id === id) || documents[1];
  
  // Find associated quote from mock conversations
  const citationMsg = initialConversations.find(m => m.citation && m.citation.documentId === doc.id);
  const citation = citationMsg ? citationMsg.citation : null;

  return (
    <div className="source-detail-page">
      <TopHeader 
        title="Detail Sumber" 
        action={
          <Button variant="outline" icon={<ArrowLeft size={16} />} onClick={() => navigate(-1)}>
            Kembali
          </Button>
        }
      />

      <div className="source-content-grid">
        <div className="source-main">
          <Card className="source-quote-card" padding="lg">
            <h3 className="section-title">Kutipan Sumber</h3>
            <div className="quote-container">
              {citation ? (
                <>
                  <p className="quote-text">
                    <span className="quote-highlight">{citation.quote}</span>
                  </p>
                  <div className="quote-meta">
                    Halaman {citation.page}
                  </div>
                </>
              ) : (
                <p>Bagian kutipan tidak ditemukan untuk simulasi ini.</p>
              )}
            </div>
            
            <div className="quote-actions">
              <Button 
                onClick={() => window.open(doc.fileUrl, '_blank')}
                icon={<ExternalLink size={16} />}
              >
                Buka Dokumen PDF
              </Button>
            </div>
          </Card>
        </div>

        <div className="source-sidebar">
          <Card className="source-meta-card">
            <div className="doc-icon-large">
              <FileText size={32} />
            </div>
            <h2 className="doc-title-large">{doc.name}</h2>
            <StatusBadge status={doc.status} />
            
            <div className="meta-list">
              <div className="meta-item">
                <span className="meta-label">Kategori</span>
                <span className="meta-value">{doc.category}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Versi</span>
                <span className="meta-value">{doc.version}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Masa Berlaku</span>
                <span className="meta-value">{doc.validity}</span>
              </div>
              {citation && (
                <div className="meta-item highlight-item">
                  <span className="meta-label">Bagian Referensi</span>
                  <span className="meta-value">{citation.section}</span>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default SourceDetail;
