import React, { useState } from 'react';
import { Play, Copy, RefreshCw, FileText, ScanLine, FileCheck } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import { EmptyState, ErrorState, LoadingState } from '../components/common/StateUI';
import { documents } from '../data/documents';
import { mockOCRData } from '../data/ocrData';
import { useI18n } from '../i18n';
import './ocr.css';

const OCR = () => {
  const { t } = useI18n();
  const [selectedDocId, setSelectedDocId] = useState('');
  const [ocrState, setOcrState] = useState('INITIAL'); // INITIAL, PROCESSING, SUCCESS, ERROR
  
  const selectedDoc = documents.find(d => d.id === selectedDocId);

  const startOCR = () => {
    if (!selectedDocId) return;
    
    setOcrState('PROCESSING');
    
    // Simulate OCR processing time
    setTimeout(() => {
      // Randomly fail 10% of the time to show error state, but mostly succeed
      const isSuccess = Math.random() > 0.1;
      if (isSuccess) {
        setOcrState('SUCCESS');
      } else {
        setOcrState('ERROR');
      }
    }, 2500);
  };

  const resetOCR = () => {
    setOcrState('INITIAL');
    setSelectedDocId('');
  };

  const copyText = (text) => {
    navigator.clipboard?.writeText(text).then(() => alert(t('ocr.copied'))).catch(() => {});
  };

  return (
    <div className="ocr-page">
      <TopHeader title={t('ocr.title')} />

      <div className="ocr-content-wrapper">
        
        {/* Page Hero Description */}
        <div className="ocr-hero">
          <div className="ocr-hero-icon bg-blue-tint">
            <ScanLine size={28} />
          </div>
          <div className="ocr-hero-text">
            <h1 className="ocr-hero-title">{t('ocr.heroTitle')}</h1>
            <p className="ocr-hero-subtitle">
              {t('ocr.heroText')}
            </p>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="ocr-toolbar card-elevated">
          <div className="ocr-toolbar-left">
            <FileCheck size={20} className="toolbar-icon" />
            <h2 className="toolbar-title">{t('ocr.toolbarTitle')}</h2>
          </div>
          <div className="ocr-toolbar-right">
            <div className="selector-group">
              <label htmlFor="doc-select" className="sr-only">{t('ocr.selectLabel')}</label>
              <select 
                id="doc-select" 
                className="doc-select"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                disabled={ocrState === 'PROCESSING'}
              >
                <option value="">{t('ocr.selectPlaceholder')}</option>
                {documents.map(doc => (
                  <option key={doc.id} value={doc.id}>{doc.name}</option>
                ))}
              </select>
            </div>
            <Button 
              size="md" 
              onClick={startOCR} 
              disabled={!selectedDocId || ocrState === 'PROCESSING'}
              icon={<Play size={16} />}
            >
              {t('ocr.start')}
            </Button>
          </div>
        </div>

        <div className="ocr-workspace">
          {/* Left Column: Preview */}
          <div className="ocr-column ocr-preview card-elevated">
            <div className="column-header">
              <h3 className="column-title">{t('ocr.viewer')}</h3>
            </div>
            <div className="column-body preview-container">
              {!selectedDoc ? (
                <EmptyState 
                  icon={FileText}
                  title={t('ocr.previewEmptyTitle')}
                  description={t('ocr.previewEmptyText')}
                />
              ) : (
                <iframe 
                  src={`${selectedDoc.fileUrl}#toolbar=0`} 
                  title={t('ocr.previewFrame')}
                  className="pdf-preview-iframe"
                />
              )}
            </div>
          </div>

          {/* Right Column: Results */}
          <div className="ocr-column ocr-results card-elevated">
            <div className="column-header">
              <h3 className="column-title">{t('ocr.terminal')}</h3>
            </div>
            <div className={`column-body results-container ${ocrState !== 'SUCCESS' ? 'centered-state' : ''}`}>
              
              {ocrState === 'INITIAL' && (
                <EmptyState 
                  title={t('ocr.waitingTitle')}
                  description={t('ocr.waitingText')}
                />
              )}

              {ocrState === 'PROCESSING' && (
                <LoadingState message={t('ocr.processing')} />
              )}

              {ocrState === 'ERROR' && (
                <ErrorState 
                  title={t('ocr.errorTitle')}
                  description={t('ocr.errorText')}
                  onRetry={startOCR}
                />
              )}

              {ocrState === 'SUCCESS' && selectedDocId && mockOCRData[selectedDocId] && (
                <div className="ocr-success-view">
                  <div className="success-banner">{t('ocr.success')}</div>
                  
                  <div className="ocr-stats-bar">
                    <div className="stat-item">
                      <span className="stat-value">{mockOCRData[selectedDocId].stats.chars}</span>
                      <span className="stat-label">{t('ocr.chars')}</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-value">{mockOCRData[selectedDocId].stats.words}</span>
                      <span className="stat-label">{t('ocr.words')}</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-value">{mockOCRData[selectedDocId].stats.paragraphs}</span>
                      <span className="stat-label">{t('ocr.paragraphs')}</span>
                    </div>
                  </div>

                  <div className="text-processing-grid">
                    <div className="text-box-col">
                      <div className="text-box-header">
                        <h4>{t('ocr.rawText')}</h4>
                        <button className="copy-btn" onClick={() => copyText(mockOCRData[selectedDocId].rawText)}>
                          <Copy size={13} /> {t('ocr.copy')}
                        </button>
                      </div>
                      <div className="text-box-content raw-text">
                        {mockOCRData[selectedDocId].rawText}
                      </div>
                    </div>
                    
                    <div className="text-box-col">
                      <div className="text-box-header">
                        <h4>{t('ocr.cleanText')}</h4>
                        <button className="copy-btn" onClick={() => copyText(mockOCRData[selectedDocId].processedText)}>
                          <Copy size={13} /> {t('ocr.copy')}
                        </button>
                      </div>
                      <div className="text-box-content processed-text">
                        {mockOCRData[selectedDocId].processedText}
                      </div>
                    </div>
                  </div>

                  <div className="ocr-actions">
                    <Button variant="outline" size="sm" onClick={resetOCR} icon={<RefreshCw size={14} />}>
                      {t('ocr.clear')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default OCR;
