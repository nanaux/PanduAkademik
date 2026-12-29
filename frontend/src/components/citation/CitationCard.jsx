import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, ChevronRight } from 'lucide-react';
import Card from '../common/Card';
import './CitationCard.css';

const CitationCard = ({ citation }) => {
  const navigate = useNavigate();

  if (!citation) return null;

  return (
    <div className="citation-wrapper">
      <div className="citation-eyebrow">SUMBER JAWABAN</div>
      <Card className="citation-card">
        <div className="citation-indicator"></div>
        <div className="citation-content">
          <div className="citation-header">
            <div className="citation-doc-info">
              <FileText size={16} className="citation-icon" />
              <span className="citation-doc-name">{citation.documentName}</span>
            </div>
            <span className="citation-status">{citation.status || 'Dokumen resmi'}</span>
          </div>
          
          <div className="citation-details">
            <div className="detail-item">
              <span className="detail-label">Bagian:</span>
              <span className="detail-value">{citation.section}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Halaman:</span>
              <span className="detail-value">{citation.page}</span>
            </div>
          </div>
          
          <button 
            className="citation-action-btn"
            onClick={() => navigate(`/source/${citation.documentId}`)}
          >
            Lihat Sumber <ChevronRight size={16} />
          </button>
        </div>
      </Card>
    </div>
  );
};

export default CitationCard;
