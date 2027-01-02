import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck, Search, Filter, AlertCircle, CheckCircle2,
  FileText, X, ExternalLink, Inbox,
} from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './Validasi.css';
import { api, auth, mapDocument } from '../../api/client';
import { useI18n } from '../../i18n';
import ValidityCell from '../../components/admin/ValidityCell';

/* What an admin is actually confirming when they approve a document. Each
   item has to be ticked before the approve button unlocks, so "validated"
   means something specific rather than "someone clicked yes". */
const CHECKLIST = ['resmi', 'lengkap', 'versi', 'berlaku'].map(id => ({ id, labelKey: `validasi.check.${id}` }));

const Validasi = () => {
  const { t, tStatus } = useI18n();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [sourceFilter, setSourceFilter] = useState('Semua');
  const [review, setReview] = useState(null);
  const [checked, setChecked] = useState({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const load = useCallback(({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    return api('/api/documents')
      .then(rows => {
        const docs = rows.map(mapDocument);
        setDocuments(docs);
        /* Keep an open review panel in step with the server copy. */
        setReview(current => (current ? docs.find(d => d.id === current.id) || current : current));
      })
      .catch(e => setFeedback({ tone: 'error', text: t('validasi.err.load', { msg: e.message }) }))
      .finally(() => { if (!silent) setLoading(false); });
  }, []);

  useEffect(() => { load(); }, [load]);

  /* While any queued document is still being ingested, re-check every 5s so
     the approve button unlocks by itself when processing finishes. */
  const stillProcessing = documents.some(d =>
    d.status === 'Menunggu Validasi' && (d.ingestStatus === 'belum' || d.ingestStatus === 'diproses'));
  useEffect(() => {
    if (!stillProcessing) return undefined;
    const timer = setInterval(() => load({ silent: true }), 5000);
    return () => clearInterval(timer);
  }, [stillProcessing, load]);

  const pending = documents.filter(doc => doc.status === 'Menunggu Validasi');

  const sources = ['Semua', ...Array.from(new Set(pending.map(d => d.origin).filter(Boolean)))];

  const visible = pending.filter(doc => {
    const matchesQuery = !q || doc.name.toLowerCase().includes(q.toLowerCase());
    const matchesSource = sourceFilter === 'Semua' || doc.origin === sourceFilter;
    return matchesQuery && matchesSource;
  });

  const openReview = (doc) => {
    setReview(doc);
    setChecked({});
    setNote('');
  };

  const closeReview = () => {
    setReview(null);
    setChecked({});
    setNote('');
  };

  const allChecked = CHECKLIST.every(item => checked[item.id]);
  const ingestReady = review?.ingestStatus === 'selesai';
  const ingestLabel = ['belum', 'diproses', 'selesai', 'gagal'].includes(review?.ingestStatus)
    ? t(`validasi.ingest.${review.ingestStatus}`) : '-';

  const approve = async () => {
    if (!allChecked || !ingestReady || busy) return;
    setBusy(true);
    try {
      await api(`/api/documents/${review.id}/verify`, { method: 'POST', body: { note: note.trim() || null } });
      setFeedback({ tone: 'success', text: t('validasi.notice.approved', { name: review.name }) });
      closeReview();
      load();
    } catch (e) {
      setFeedback({ tone: 'error', text: t('validasi.err.approve', { msg: e.message }) });
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (busy) return;
    if (!note.trim()) {
      setFeedback({ tone: 'error', text: t('validasi.err.noteRequired') });
      return;
    }
    setBusy(true);
    try {
      await api(`/api/documents/${review.id}/revoke`, { method: 'POST', body: { note: t('validasi.rejectNote', { note: note.trim() }) } });
      setFeedback({ tone: 'success', text: t('validasi.notice.rejected', { name: review.name }) });
      closeReview();
      load();
    } catch (e) {
      setFeedback({ tone: 'error', text: t('validasi.err.reject', { msg: e.message }) });
    } finally {
      setBusy(false);
    }
  };

  const openPdf = (doc) =>
    window.open(`/api/documents/${doc.id}/admin-file?token=${encodeURIComponent(auth.token || '')}`, '_blank');

  return (
    <div className="admin-page-container">
      <div className="admin-page-header-row">
        <div className="admin-page-header">
          <h2>{t('validasi.title')}</h2>
          <p className="subtitle">{t('validasi.subtitle')}</p>
        </div>

        <div className="admin-header-actions">
          <div className="admin-search-input">
            <Search size={16} color="var(--text-muted)" aria-hidden="true" />
            <label htmlFor="validasi-search" className="sr-only">{t('validasi.searchLabel')}</label>
            <input
              id="validasi-search"
              type="text"
              placeholder={t('validasi.searchPh')}
              value={q}
              onChange={e => setQ(e.target.value)}
            />
          </div>
          <div className="admin-filter-dropdown">
            <Filter size={16} aria-hidden="true" />
            <label htmlFor="validasi-source" className="sr-only">{t('validasi.sourceLabel')}</label>
            <select id="validasi-source" value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
              {sources.map(source => (
                <option key={source} value={source}>
                  {source === 'Semua' ? t('validasi.allSources') : source}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {feedback && (
        <div className={`admin-banner ${feedback.tone}`} role="status">
          {feedback.tone === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label={t('validasi.closeMsg')}>
            <X size={16} />
          </button>
        </div>
      )}

      {!loading && pending.length > 0 && (
        <div className="admin-banner warning">
          <AlertCircle size={18} />
          <span>
            {t('validasi.pendingBanner', { n: pending.length })}
          </span>
        </div>
      )}

      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t('validasi.th.name')}</th>
              <th>{t('validasi.th.version')}</th>
              <th>{t('validasi.th.source')}</th>
              <th>{t('validasi.th.validity')}</th>
              <th>{t('validasi.th.submitted')}</th>
              <th>{t('validasi.th.status')}</th>
              <th>{t('validasi.th.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              [0, 1].map(row => (
                <tr key={`skeleton-${row}`} className="admin-row-skeleton">
                  <td colSpan={7}><span className="skeleton-bar" /></td>
                </tr>
              ))
            )}

            {!loading && visible.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <div className="admin-empty-state">
                    <Inbox size={32} color="var(--text-muted)" />
                    <h4>{pending.length === 0 ? t('validasi.empty.title') : t('validasi.empty.noMatch')}</h4>
                    <p>
                      {pending.length === 0
                        ? t('validasi.empty.text')
                        : t('validasi.empty.noMatchText')}
                    </p>
                  </div>
                </td>
              </tr>
            )}

            {!loading && visible.map((doc) => (
              <tr key={doc.id}>
                <td>
                  <div className="cell-title">
                    <FileText size={16} color="var(--primary)" />
                    <strong>{doc.name}</strong>
                  </div>
                </td>
                <td>{doc.version || '-'}</td>
                <td>{doc.origin || '-'}</td>
                <td><ValidityCell doc={doc} /></td>
                <td>{doc.updated || '-'}</td>
                <td>
                  <span className="admin-status-badge warning">{tStatus('Menunggu Validasi')}</span>
                  {doc.ingestStatus !== 'selesai' && (
                    <span className="cell-sub">{doc.ingestStatus === 'gagal' ? t('validasi.ingest.gagal') : t('validasi.ingest.diproses')}</span>
                  )}
                </td>
                <td>
                  <button type="button" className="admin-btn-sm primary" onClick={() => openReview(doc)}>
                    <ShieldCheck size={14} /> {t('validasi.btn.review')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {review && (
        <div className="validasi-overlay" onClick={closeReview}>
          <section
            className="validasi-panel"
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="validasi-title"
          >
            <header className="validasi-panel-header">
              <div>
                <span className="eyebrow">{t('validasi.panel.eyebrow')}</span>
                <h3 id="validasi-title">{review.name}</h3>
              </div>
              <button type="button" className="close-btn" onClick={closeReview} aria-label={t('validasi.close')}>
                <X size={20} />
              </button>
            </header>

            <div className="validasi-panel-body">
              <dl className="validasi-meta">
                <div><dt>{t('validasi.meta.category')}</dt><dd>{review.category || '-'}</dd></div>
                <div><dt>{t('validasi.meta.number')}</dt><dd>{review.docNumber || review.id}</dd></div>
                <div><dt>{t('validasi.meta.version')}</dt><dd>{review.version || '-'}</dd></div>
                <div><dt>{t('validasi.meta.source')}</dt><dd>{review.origin || '-'}</dd></div>
                <div><dt>{t('validasi.meta.validity')}</dt><dd>{review.validity}</dd></div>
                <div><dt>{t('validasi.meta.indexed')}</dt><dd className="tabular">{t('validasi.meta.parts', { n: review.chunkCount ?? 0 })}</dd></div>
                <div><dt>{t('validasi.meta.processing')}</dt><dd>{ingestLabel}</dd></div>
              </dl>

              {!ingestReady && (
                <div className={`admin-banner ${review.ingestStatus === 'gagal' ? 'error' : 'warning'}`}>
                  <AlertCircle size={18} />
                  <span>
                    {review.ingestStatus === 'gagal'
                      ? t('validasi.ingestFailed', { err: review.ingestError ? `: ${review.ingestError}` : '' })
                      : t('validasi.ingestPending')}
                  </span>
                </div>
              )}

              <button type="button" className="validasi-open-pdf" onClick={() => openPdf(review)}>
                <ExternalLink size={16} /> {review.fileType === 'docx' ? t('validasi.btn.downloadWord') : t('validasi.btn.openPdf')}
              </button>

              <fieldset className="validasi-checklist">
                <legend>{t('validasi.checklist')}</legend>
                {CHECKLIST.map(item => (
                  <label key={item.id} className="validasi-check">
                    <input
                      type="checkbox"
                      checked={Boolean(checked[item.id])}
                      onChange={e => setChecked({ ...checked, [item.id]: e.target.checked })}
                    />
                    <span>{t(item.labelKey)}</span>
                  </label>
                ))}
              </fieldset>

              <div className="validasi-note">
                <label htmlFor="validasi-catatan">{t('validasi.note')}</label>
                <textarea
                  id="validasi-catatan"
                  rows={3}
                  placeholder={t('validasi.notePh')}
                  value={note}
                  onChange={e => setNote(e.target.value)}
                />
              </div>
            </div>

            <footer className="validasi-panel-footer">
              <button type="button" className="admin-btn-ghost danger" onClick={reject} disabled={busy}>
                {t('validasi.btn.reject')}
              </button>
              <button type="button" className="admin-btn-primary" onClick={approve} disabled={!allChecked || !ingestReady || busy}>
                <ShieldCheck size={16} />
                {busy ? t('validasi.btn.processing') : t('validasi.btn.approve')}
              </button>
            </footer>

            {ingestReady && !allChecked && (
              <p className="validasi-hint">{t('validasi.hint')}</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default Validasi;
