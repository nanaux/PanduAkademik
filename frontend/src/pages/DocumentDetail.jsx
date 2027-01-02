import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, FileText, Info } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import Button from '../components/common/Button';
import Card from '../components/common/Card';
import StatusBadge from '../components/common/StatusBadge';
import { api, mapDocument } from '../api/client';
import { LoadingState, ErrorState } from '../components/common/StateUI';
import { useI18n } from '../i18n';
import './DocumentDetail.css';

const DocumentDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [iframeError, setIframeError] = useState(false);
  const [iframeLoading, setIframeLoading] = useState(true);

  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/api/documents/public')
      .then(rows => setDoc(rows.map(mapDocument).find(d => d.id === id) || null))
      .catch(() => setDoc(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingState message={t('docs.detailLoading')} />;

  if (!doc) {
    return (
      <ErrorState
        title={t('docs.emptyTitle')}
        description={t('docs.detailNotFound')}
        onRetry={() => navigate('/documents')}
      />
    );
  }

  return (
    <div className="document-detail-page">
      <TopHeader
        title={t('docs.detailTitle')}
        action={
          <Button variant="outline" icon={<ArrowLeft size={16} />} onClick={() => navigate('/documents')}>
            {t('common.back')}
          </Button>
        }
      />

      <div className="doc-detail-grid">
        <div className="doc-preview-column">
          <Card className="doc-preview-card" padding="none">
            {doc.fileType === 'docx' ? (
              <div className="doc-word-panel">
                <FileText size={40} aria-hidden="true" />
                <h3>{t('docs.wordTitle')}</h3>
                <p>{t('docs.wordText')}</p>
                <Button onClick={() => window.open(doc.fileUrl, '_blank')} icon={<ExternalLink size={16} />}>{t('docs.downloadDoc')}</Button>
              </div>
            ) : (<>
            {iframeLoading && !iframeError && (
              <div className="pdf-loading-overlay">
                <LoadingState message={t('docs.loadingPdf')} />
              </div>
            )}

            {iframeError ? (
              <ErrorState
                title={t('docs.pdfErrorTitle')}
                description={t('docs.pdfErrorText')}
                onRetry={() => window.open(doc.fileUrl, '_blank')}
              />
            ) : (
              <iframe
                className="pdf-iframe"
                src={`${doc.fileUrl}#toolbar=0`}
                title={doc.name}
                onLoad={() => setIframeLoading(false)}
                onError={() => {
                  setIframeError(true);
                  setIframeLoading(false);
                }}
              />
            )}
            </>)}
          </Card>
        </div>

        <div className="doc-info-column">
          <Card className="doc-meta-card">
            <h3 className="section-title">{t('docs.metadata')}</h3>
            <div className="meta-list">
              <div className="meta-item">
                <span className="meta-label">{t('docs.metaStatus')}</span>
                <StatusBadge status={doc.status} />
              </div>
              <div className="meta-item">
                <span className="meta-label">{t('docs.metaCategory')}</span>
                <span className="meta-value">{doc.category}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">{t('common.version')}</span>
                <span className="meta-value">{doc.version}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">{t('docs.metaValidity')}</span>
                <span className="meta-value">{doc.validity}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">{t('docs.metaPages')}</span>
                <span className="meta-value">{t('common.pages', { n: doc.pages })}</span>
              </div>
            </div>

            <div className="doc-actions">
              <Button fullWidth onClick={() => window.open(doc.fileUrl, '_blank')} icon={<ExternalLink size={16} />}>
                {doc.fileType === 'docx' ? t('docs.downloadWord') : t('docs.openPdfTab')}
              </Button>
            </div>
          </Card>

          <Card className="doc-usage-card">
            <div className="usage-header">
              <Info size={18} className="usage-icon" />
              <h3 className="usage-title">{t('docs.usageTitle')}</h3>
            </div>
            <p className="usage-text">
              {t('docs.usageText')} <strong>{doc.category}</strong>.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default DocumentDetail;
