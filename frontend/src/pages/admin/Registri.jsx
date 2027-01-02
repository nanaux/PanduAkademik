import React, { useState, useEffect, useRef } from 'react';
import { Search, Layers, Clock, AlertTriangle, Ban, BadgeCheck, Upload, Edit2, Archive, Eye, ShieldAlert, X, FileText, Info, AlertCircle, FileSearch, FileArchive, CheckCircle2, ExternalLink } from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './Registri.css';
import './registri-redesign.css';
import { api, auth, mapDocument } from '../../api/client';
import { UPLOAD_LIMITS, limitHint, validateFile, formatBytes, kindForFile } from '../../config/uploads';
import { useI18n } from '../../i18n';
import ValidityCell from '../../components/admin/ValidityCell';

/* Pilihan cepat "Sumber" (unit penerbit). Admin tetap bisa mengetik sumber lain. */
const ORIGINS = [
  'Universitas Negeri Padang',
  'Rektorat UNP',
  'Biro Akademik dan Kemahasiswaan',
  'Fakultas Ilmu Pendidikan',
  'Fakultas Bahasa dan Seni',
  'Fakultas Matematika dan Ilmu Pengetahuan Alam',
  'Fakultas Ilmu Sosial',
  'Fakultas Teknik',
  'Fakultas Ilmu Keolahragaan',
  'Fakultas Ekonomi dan Bisnis',
  'Fakultas Psikologi dan Kesehatan',
  'Fakultas Pariwisata dan Perhotelan',
  'Sekolah Pascasarjana',
  'LP2M UNP',
  'Direktorat Teknologi Informasi',
];

/* Topik bersama dokumen resmi & Info Kampus (label: common.js topic.*). */
const TOPICS = ['akademik', 'maba', 'kkn', 'beasiswa', 'lomba', 'seminar', 'karier', 'berita'];

const CATEGORIES = ['Pedoman', 'Tugas Akhir', 'PKL / Magang', 'SOP', 'Peraturan', 'Pengumuman / Informasi'];

const Registri = () => {
  const { t, tStatus, lang } = useI18n();
  const [modalType, setModalType] = useState(null); // 'tambah' | 'detail' | null
  const [selectedDoc, setSelectedDoc] = useState(null);

  // ---- Data dari backend (menggantikan mockDocuments) ----
  const [mockDocuments, setDocs] = useState([]);
  const [q, setQ] = useState('');
  const [preview, setPreview] = useState([]);
  const [saving, setSaving] = useState(false);
  const emptyForm = { name: '', category: 'Pedoman', topic: 'akademik', doc_number: '', version: '', year: '', origin: 'Universitas Negeri Padang', status: 'Menunggu Validasi', valid_from: '', valid_until: '' };
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [topicFilter, setTopicFilter] = useState('Semua');
  const [loading, setLoading] = useState(true);
  const fileRef = useRef(null);

  const [batchResult, setBatchResult] = useState(null);
  const [notice, setNotice] = useState(null);
  const [formError, setFormError] = useState('');
  const isArchive = file ? kindForFile(file) === 'archive' : false;

  const chooseFile = (candidate) => {
    if (!candidate) return;
    const result = validateFile(candidate, kindForFile(candidate));
    if (!result.ok) {
      setFile(null);
      setFileError(result.message);
      return;
    }
    setFile(candidate);
    setFileError('');
    // Isi nama dokumen dari nama berkas bila masih kosong ("Pedoman_Cuti-2027.docx" -> "Pedoman Cuti 2027")
    if (kindForFile(candidate) === 'document' && !form.name.trim()) {
      const title = candidate.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
      setForm(f => ({ ...f, name: title }));
    }
  };
  const setField = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const load = () => {
    setLoading(true);
    return api(`/api/documents${q ? `?q=${encodeURIComponent(q)}` : ''}`)
      .then(rows => setDocs(rows.map(mapDocument)))
      .catch(e => console.error(t('registri.loadFailed'), e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => { const timer = setTimeout(load, 300); return () => clearTimeout(timer); }, [q]);

  const sleep = (ms) => new Promise(res => setTimeout(res, ms));

  /* A ZIP goes to /api/documents/batch: one request, many documents. Shared
     metadata applies to every PDF/Word file inside; names come from the file names. */
  const saveBatch = async (isAnnouncement) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('category', form.category);
    fd.append('topic', form.topic || 'akademik');
    fd.append('doc_type', isAnnouncement ? 'pengumuman' : 'aturan');
    ['version', 'year', 'origin', 'valid_from', 'valid_until'].forEach(k => { if (form[k]) fd.append(k, form[k]); });
    setSaving(true);
    try {
      const res = await api('/api/documents/batch', { method: 'POST', form: fd });
      setBatchResult(res);
      setForm(emptyForm); setFile(null);
      closeModal();
      load();
    } catch (e) {
      setFileError(t('registri.err.zipUpload', { msg: e.message }));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    if (!file) { setFileError(t('registri.err.noFile')); return; }
    const isAnnouncement = form.category.startsWith('Pengumuman');
    if (isAnnouncement && !form.valid_until) { setFormError(t('registri.err.announcementEnd')); return; }
    if (isArchive) return saveBatch(isAnnouncement);
    if (!form.name.trim()) { setFormError(t('registri.err.nameRequired')); return; }
    const fd = new FormData();
    fd.append('file', file);
    fd.append('name', form.name);
    fd.append('category', form.category);
    fd.append('topic', form.topic || 'akademik');
    fd.append('doc_type', isAnnouncement ? 'pengumuman' : 'aturan');
    ['doc_number', 'version', 'year', 'origin', 'valid_from', 'valid_until'].forEach(k => { if (form[k]) fd.append(k, form[k]); });
    setSaving(true);
    try {
      const doc = await api('/api/documents', { method: 'POST', form: fd });
      let ingestNote = null;
      // Bila admin memilih "Terverifikasi": tunggu dokumen selesai diolah, lalu verifikasi
      if (form.status === 'Terverifikasi') {
        let d = doc;
        for (let i = 0; i < 60 && (d.ingest_status === 'belum' || d.ingest_status === 'diproses'); i++) {
          await sleep(2000);
          d = await api(`/api/documents/${doc.id}`);
        }
        if (d.ingest_status === 'selesai') await api(`/api/documents/${doc.id}/verify`, { method: 'POST' });
        else ingestNote = t('registri.notice.ingestFailed', { err: d.ingest_error || t(`ingest.${d.ingest_status}`) });
      }
      setNotice(ingestNote ? { tone: 'warning', text: ingestNote } : { tone: 'success', text: t('registri.notice.added', { name: form.name.trim() }) });
      setForm(emptyForm); setFile(null);
      closeModal();
      load();
    } catch (e) {
      setFormError(t('registri.err.save', { msg: e.message }));
    } finally {
      setSaving(false);
    }
  };

  const validate = async (doc) => {
    try {
      await api(`/api/documents/${doc.id}/verify`, { method: 'POST' });
      setNotice({ tone: 'success', text: t('registri.notice.validated', { name: doc.name }) });
      closeModal();
      load();
    } catch (e) { setNotice({ tone: 'error', text: t('registri.err.validate', { msg: e.message }) }); }
  };

  const revoke = async (doc) => {
    if (!window.confirm(t('registri.confirmRevoke', { name: doc.name }))) return;
    try {
      await api(`/api/documents/${doc.id}/revoke`, { method: 'POST', body: { note: t('registri.revokeNote') } });
      setNotice({ tone: 'success', text: t('registri.notice.revoked', { name: doc.name }) });
      load();
    } catch (e) { setNotice({ tone: 'error', text: t('registri.err.revoke', { msg: e.message }) }); }
  };

  const openPdf = (doc) => window.open(`/api/documents/${doc.id}/admin-file?token=${encodeURIComponent(auth.token || '')}`, '_blank');

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Terverifikasi': return <span className="admin-status-badge success">{tStatus(status)}</span>;
      case 'Menunggu Validasi': return <span className="admin-status-badge warning">{tStatus(status)}</span>;
      case 'Kedaluwarsa': return <span className="admin-status-badge danger">{tStatus(status)}</span>;
      case 'Dicabut':
      case 'Tidak Berlaku':
        return <span className="admin-status-badge neutral">{tStatus('Tidak Berlaku') || 'Tidak Berlaku'}</span>;
      /* An unfamiliar status from the backend still shows its own name rather
         than leaving the cell blank. */
      default: return <span className="admin-status-badge neutral">{status ? tStatus(status) : '-'}</span>;
    }
  };

  const openDetail = (doc) => {
    setSelectedDoc(doc);
    setModalType('detail');
    setPreview([]);
    api(`/api/documents/${doc.id}/chunks`).then(c => setPreview(c.slice(0, 4))).catch(() => setPreview([]));
  };

  const [editingId, setEditingId] = useState(null);
  const isEdit = modalType === 'edit';

  /* Edit opens the same form, pre-filled, and saves with PATCH. The file and
     the status are not editable here: a new file is a new version, and status
     changes go through validation. */
  const openEdit = (doc) => {
    setForm({
      name: doc.name || '',
      category: doc.category || 'Pedoman',
      topic: doc.topic || 'akademik',
      doc_number: doc.docNumber || '',
      version: doc.version || '',
      year: doc.year && doc.year !== '-' ? String(doc.year) : '',
      origin: doc.origin || '',
      status: doc.status,
      valid_from: doc.validFrom || '',
      valid_until: doc.validUntilRaw || '',
    });
    setEditingId(doc.id);
    setSelectedDoc(null);
    setModalType('edit');
  };

  const handleUpdate = async () => {
    if (saving) return;
    if (!form.name.trim()) { setFormError(t('registri.err.nameRequired')); return; }
    const isAnnouncement = form.category.startsWith('Pengumuman');
    if (isAnnouncement && !form.valid_until) { setFormError(t('registri.err.announcementEnd')); return; }
    setSaving(true);
    try {
      await api(`/api/documents/${editingId}`, {
        method: 'PATCH',
        body: {
          name: form.name.trim(),
          category: form.category,
          topic: form.topic || 'akademik',
          doc_number: form.doc_number || null,
          version: form.version || 'V.1',
          year: form.year ? Number(form.year) : null,
          origin: form.origin.trim() || 'Universitas Negeri Padang',
          doc_type: isAnnouncement ? 'pengumuman' : 'aturan',
          valid_from: form.valid_from || null,
          valid_until: form.valid_until || null,
        },
      });
      setNotice({ tone: 'success', text: t('registri.notice.metaSaved') });
      setForm(emptyForm);
      closeModal();
      load();
    } catch (e) {
      setFormError(t('registri.err.update', { msg: e.message }));
    } finally {
      setSaving(false);
    }
  };

  const closeModal = () => {
    setEditingId(null);
    setFormError('');
    setModalType(null);
    setSelectedDoc(null);
    setFileError('');
    setDragging(false);
  };

  const visibleDocs = mockDocuments
    .filter(doc => {
      if (statusFilter === 'Semua') return true;
      if (statusFilter === 'Tidak Berlaku') return doc.status === 'Tidak Berlaku' || doc.status === 'Dicabut';
      return doc.status === statusFilter;
    })
    .filter(doc => topicFilter === 'Semua' || (doc.topic || 'akademik') === topicFilter);

  const statusOptions = ['Semua', 'Terverifikasi', 'Menunggu Validasi', 'Kedaluwarsa', 'Tidak Berlaku'];
  const countOf = (st) => mockDocuments.filter(d => (st === 'Semua' ? true : st === 'Tidak Berlaku' ? (d.status === 'Tidak Berlaku' || d.status === 'Dicabut') : d.status === st)).length;
  const STATUS_TILES = [
    { key: 'Semua', icon: Layers, tone: 'blue', label: ({ id: 'Semua dokumen', en: 'All documents', zh: '全部文件' })[lang] || 'Semua dokumen' },
    { key: 'Terverifikasi', icon: BadgeCheck, tone: 'green' },
    { key: 'Menunggu Validasi', icon: Clock, tone: 'amber' },
    { key: 'Kedaluwarsa', icon: AlertTriangle, tone: 'rose' },
    { key: 'Tidak Berlaku', icon: Ban, tone: 'slate' },
  ];

  return (
    <div className="admin-page-container">
      {/* Tambah/Edit Modal */}
      {(modalType === 'tambah' || isEdit) && (
        <div className="registri-modal-overlay" onClick={closeModal}>
          <div className="registri-modal" onClick={e => e.stopPropagation()}>
            <div className="registri-modal-header">
              <div className="registri-modal-title-wrap">
                <div className="registri-modal-icon-badge">
                  {isEdit ? <Edit2 size={18} /> : <Upload size={18} />}
                </div>
                <div>
                  <h3 className="registri-modal-title">{isEdit ? t('registri.modal.editTitle') : t('registri.modal.addTitle')}</h3>
                  <p className="registri-modal-subtitle">
                    {isEdit ? 'Perbarui metadata resmi dokumen untuk referensi sistem Pandu' : 'Unggah dan daftarkan dokumen resmi ke registri pengetahuan Pandu'}
                  </p>
                </div>
              </div>
              <button type="button" className="registri-modal-close-btn" onClick={closeModal} aria-label={t('registri.closeAria')}>
                <X size={18} />
              </button>
            </div>

            <div className="registri-modal-body">
              <div className="doc-info-notice">
                <Info size={16} className="notice-icon" />
                <span>{t('registri.modal.notice')}</span>
              </div>

              <div className="registri-form-grid">
                <div className="form-group full-width">
                  <label htmlFor="registri-name">{t('registri.f.name')} {isArchive ? '' : '*'}</label>
                  <input
                    id="registri-name"
                    type="text"
                    className="form-input"
                    placeholder={isArchive ? t('registri.f.namePhZip') : t('registri.f.namePh')}
                    value={form.name}
                    onChange={setField('name')}
                    disabled={isArchive}
                  />
                </div>

                <div className="form-group">
                  <label>{t('registri.f.category')}</label>
                  <select className="form-input" value={form.category} onChange={setField('category')}>
                    {/* Nilai tetap bahasa Indonesia (disimpan backend); hanya labelnya yang diterjemahkan. */}
                    {CATEGORIES.map(c => <option key={c} value={c}>{t(`registri.cat.${c}`)}</option>)}
                    {form.category && !CATEGORIES.includes(form.category) && <option value={form.category}>{form.category}</option>}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="registri-topic">{t('registri.f.topic')}</label>
                  <select id="registri-topic" className="form-input" value={form.topic || 'akademik'} onChange={setField('topic')}>
                    {TOPICS.map(x => <option key={x} value={x}>{t(`topic.${x}`)}</option>)}
                  </select>
                  <span className="registri-field-hint">{t('registri.f.topicHint')}</span>
                </div>

                <div className="form-group">
                  <label>{t('registri.f.docNumber')}</label>
                  <input type="text" className="form-input" placeholder={t('registri.f.docNumberPh')} value={form.doc_number} onChange={setField('doc_number')} />
                </div>

                <div className="form-group">
                  <label>{t('registri.f.version')}</label>
                  <input type="text" className="form-input" placeholder={t('registri.f.versionPh')} value={form.version} onChange={setField('version')} />
                </div>

                <div className="form-group">
                  <label htmlFor="registri-origin">{t('registri.f.origin')}</label>
                  <input id="registri-origin" type="text" className="form-input" list="registri-origin-list"
                    placeholder={t('registri.f.originPh')} value={form.origin} onChange={setField('origin')} />
                  <datalist id="registri-origin-list">
                    {ORIGINS.map(o => <option key={o} value={o} />)}
                  </datalist>
                  <span className="registri-field-hint">{t('registri.f.originHint')}</span>
                </div>

                <div className="form-group">
                  <label>{t('registri.f.year')} *</label>
                  <input type="number" className="form-input" placeholder="2026" value={form.year} onChange={setField('year')} />
                </div>

                {!isEdit && (
                  <div className="form-group">
                    <label>{t('registri.f.status')}</label>
                    <select className="form-input" value={isArchive ? 'Menunggu Validasi' : form.status} onChange={setField('status')} disabled={isArchive}>
                      <option value="Menunggu Validasi">{tStatus('Menunggu Validasi')}</option>
                      <option value="Terverifikasi">{tStatus('Terverifikasi')}</option>
                    </select>
                  </div>
                )}

                <div className="form-group">
                  <label>{t('registri.f.validFrom')}</label>
                  <input type="date" className="form-input" value={form.valid_from} onChange={setField('valid_from')} />
                </div>

                <div className="form-group">
                  <label>{t('registri.f.validUntil')}</label>
                  <input type="date" className="form-input" value={form.valid_until} onChange={setField('valid_until')} />
                </div>

                {!isEdit && (
                  <div className="form-group full-width">
                    <label htmlFor="registri-file">{t('registri.f.file')} *</label>
                    <div
                      className={`file-upload-area${dragging ? ' is-dragging' : ''}${file ? ' has-file' : ''}${fileError ? ' has-error' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => fileRef.current?.click()}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileRef.current?.click(); } }}
                      onDragOver={e => { e.preventDefault(); setDragging(true); }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={e => { e.preventDefault(); setDragging(false); chooseFile(e.dataTransfer.files[0]); }}
                    >
                      {file ? (
                        <>
                          {isArchive ? <FileArchive size={28} color="var(--success)" /> : <FileText size={28} color="var(--success)" />}
                          <p className="file-upload-name">{file.name}</p>
                          <span className="file-upload-meta">
                            {formatBytes(file.size)} · {isArchive ? t('registri.file.zipMeta')
                              : file.name.toLowerCase().endsWith('.docx') ? t('registri.file.wordReady') : t('registri.file.ready')}
                          </span>
                          <button
                            type="button"
                            className="file-upload-clear"
                            onClick={e => { e.stopPropagation(); setFile(null); setFileError(''); if (fileRef.current) fileRef.current.value = ''; }}
                          >
                            {t('registri.file.change')}
                          </button>
                        </>
                      ) : (
                        <>
                          <Upload size={28} color="var(--text-muted)" />
                          <p className="file-upload-name">{t('registri.file.drop')}</p>
                          <span className="file-upload-meta">{limitHint('document')}</span>
                          <span className="file-upload-meta">{t('registri.file.or', { hint: limitHint('archive') })}</span>
                        </>
                      )}
                      <input
                        id="registri-file"
                        ref={fileRef}
                        type="file"
                        accept={`${UPLOAD_LIMITS.document.accept},${UPLOAD_LIMITS.archive.accept}`}
                        hidden
                        onChange={e => chooseFile(e.target.files[0])}
                      />
                    </div>
                    {fileError && (
                      <p className="form-error" role="alert">
                        <AlertCircle size={14} /> {fileError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {formError && (
              <p className="form-error registri-form-error" role="alert"><AlertCircle size={14} /> {formError}</p>
            )}

            <div className="registri-modal-footer">
              <button type="button" className="registri-btn-secondary" onClick={closeModal}>
                {t('common.cancel')}
              </button>
              <button type="button" className="registri-btn-primary" onClick={isEdit ? handleUpdate : handleSave} disabled={saving}>
                {saving ? t('registri.btn.saving') : isEdit ? t('registri.btn.saveChanges') : t('registri.btn.saveDoc')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Dokumen Modal */}
      {modalType === 'detail' && selectedDoc && (
        <div className="registri-modal-overlay" onClick={closeModal}>
          <div className="registri-modal" onClick={e => e.stopPropagation()}>
            <div className="registri-modal-header">
              <div className="registri-modal-title-wrap">
                <div className="registri-modal-icon-badge">
                  <FileSearch size={18} />
                </div>
                <div>
                  <h3 className="registri-modal-title">{t('registri.detail.title')}</h3>
                  <p className="registri-modal-subtitle">{selectedDoc.origin || 'Universitas Negeri Padang'}</p>
                </div>
              </div>
              <button type="button" className="registri-modal-close-btn" onClick={closeModal} aria-label={t('registri.closeAria')}>
                <X size={18} />
              </button>
            </div>

            <div className="registri-modal-body">
              <div className="registri-detail-body">
                {/* Header Lead Card */}
                <div className="registri-detail-lead-card">
                  <div className="registri-lead-top-row">
                    <span className="registri-detail-kicker">{selectedDoc.category}</span>
                    <span className="registri-badge-wrap">{getStatusBadge(selectedDoc.status)}</span>
                  </div>
                  <h4 className="registri-detail-name">{selectedDoc.name}</h4>
                  <div className="registri-detail-lead-meta">
                    <span className={`registri-topic-chip is-${selectedDoc.topic || 'akademik'}`}>{t(`topic.${selectedDoc.topic || 'akademik'}`)}</span>
                    <span className="registri-detail-chip">Versi: {selectedDoc.version || 'V.1'}</span>
                    {selectedDoc.docNumber && <span className="registri-detail-chip">No: {selectedDoc.docNumber}</span>}
                  </div>
                </div>

                {/* 4 Metadata Cards */}
                <div className="registri-meta-cards-grid">
                  <div className="registri-meta-card">
                    <span className="registri-meta-label">{t('registri.detail.origin')}</span>
                    <span className="registri-meta-val">{selectedDoc.origin || 'Universitas Negeri Padang'}</span>
                  </div>
                  <div className="registri-meta-card">
                    <span className="registri-meta-label">{t('registri.detail.validity')}</span>
                    <span className="registri-meta-val">
                      {t('registri.detail.range', { from: selectedDoc.year || '-', until: selectedDoc.validUntil || 'Sampai tidak berlaku' })}
                    </span>
                  </div>
                  <div className="registri-meta-card">
                    <span className="registri-meta-label">{t('registri.detail.uploader') || 'Jejak Penginput'}</span>
                    <span className="registri-meta-val">
                      <strong>{selectedDoc.uploaderName || 'Admin Akademik'}</strong>
                      {selectedDoc.created ? ` (${selectedDoc.created})` : ''}
                    </span>
                  </div>
                  <div className="registri-meta-card">
                    <span className="registri-meta-label">Format Dokumen</span>
                    <span className="registri-meta-val registri-filetype-val">
                      <FileText size={15} color="var(--primary)" />
                      {selectedDoc.fileType?.toUpperCase() || 'PDF'}
                    </span>
                  </div>
                </div>

                {/* Document Text Extraction / Preview Box */}
                <div className="registri-text-preview-panel">
                  <div className="registri-preview-header">
                    <div className="registri-preview-header-left">
                      <FileText size={15} color="var(--primary)" />
                      <span>Ekstraksi Teks & Isi Dokumen</span>
                    </div>
                    <span className="registri-preview-status-pill">
                      {preview.length > 0 ? `${preview.length} Bagian Terbaca` : 'Mode Ekstraksi'}
                    </span>
                  </div>

                  <div className="registri-preview-terminal">
                    <div className="registri-preview-doc-title">
                      <h5>{selectedDoc.name.toUpperCase()}</h5>
                      <p>UNIVERSITAS NEGERI PADANG</p>
                      <div className="registri-preview-divider"></div>
                    </div>

                    {preview.length === 0 ? (
                      <div className="registri-preview-empty">
                        <p>{selectedDoc.ingestStatus === 'gagal' ? t('registri.detail.failed', { err: selectedDoc.ingestError || '' }) : t('registri.detail.notReady')}</p>
                      </div>
                    ) : (
                      <div className="registri-preview-chunks">
                        {selectedDoc.fileType === 'docx' && (
                          <p className="registri-word-note">{t('registri.detail.wordNote')}</p>
                        )}
                        {preview.map(c => (
                          <div key={c.id} className="registri-preview-chunk-item">
                            <div className="registri-chunk-badge">{c.section || t('registri.detail.page', { n: c.page })}</div>
                            <p className="registri-chunk-text">{c.text.length > 320 ? c.text.slice(0, 320) + '...' : c.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="registri-modal-footer">
              <button type="button" className="registri-btn-secondary" onClick={closeModal}>
                {t('common.close')}
              </button>
              <div className="registri-footer-right-actions">
                {selectedDoc.status === 'Menunggu Validasi' && (
                  <button type="button" className="registri-btn-success" onClick={() => validate(selectedDoc)}>
                    <ShieldAlert size={15} /> {t('registri.btn.validate')}
                  </button>
                )}
                <button type="button" className="registri-btn-outline" onClick={() => openPdf(selectedDoc)}>
                  <ExternalLink size={15} />
                  {selectedDoc.fileType === 'docx' ? t('registri.btn.downloadWord') : t('registri.btn.viewPdf')}
                </button>
                <button type="button" className="registri-btn-primary" onClick={() => openEdit(selectedDoc)}>
                  <Edit2 size={15} /> {t('registri.btn.edit')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="admin-page-header-row registri-header-row">
        <div className="admin-page-header">
          <h2>{t('registri.title')}</h2>
          <p className="subtitle">{t('registri.subtitle')}</p>
        </div>
        
        <div className="admin-header-actions">
          <button className="admin-btn-primary" onClick={() => { setForm(emptyForm); setFile(null); setModalType('tambah'); }}>
            <Upload size={16} style={{marginRight: '6px'}}/> {t('registri.btn.add')}
          </button>
        </div>

        <ul className="reg-hero-tiles" aria-label={t('registri.filterLabel')}>
          {STATUS_TILES.map(({ key, icon: Icon, tone, label }) => (
            <li key={key}>
              <button
                type="button"
                className={`reg-tile is-${tone} ${statusFilter === key ? 'is-on' : ''}`}
                aria-pressed={statusFilter === key}
                onClick={() => setStatusFilter(statusFilter === key ? 'Semua' : key)}
              >
                <span className="reg-tile-ic"><Icon size={16} aria-hidden="true" /></span>
                <span className="reg-tile-n tabular">{loading ? '–' : countOf(key)}</span>
                <span className="reg-tile-l">{label || tStatus(key)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="registri-filter-toolbar">
        <div className="admin-search-input registri-search-input">
          <Search size={16} color="var(--text-muted)" />
          <input type="text" placeholder={t('registri.searchPh')} value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div className="admin-filter-dropdown">
          <label htmlFor="registri-topic-filter" className="sr-only">{t('registri.topicFilterLabel')}</label>
          <select id="registri-topic-filter" value={topicFilter} onChange={e => setTopicFilter(e.target.value)}>
            <option value="Semua">{t('registri.allTopics')}</option>
            {TOPICS.map(x => <option key={x} value={x}>{t(`topic.${x}`)}</option>)}
          </select>
        </div>
      </div>

      {notice && (
        <div className={`admin-banner ${notice.tone}`} role="status">
          {notice.tone === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label={t('registri.closeMsg')}><X size={16} /></button>
        </div>
      )}

      {batchResult && (
        <div className={`admin-banner ${batchResult.created.length ? 'success' : 'warning'}`} role="status">
          {batchResult.created.length ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>
            {t('registri.batch.created', { n: batchResult.created.length })}
            {batchResult.skipped.length > 0 && (
              <> · {t('registri.batch.skipped', { n: batchResult.skipped.length })}{' '}
                {batchResult.skipped.map(sk => `${sk.file} (${sk.reason})`).join('; ')}
              </>
            )}
          </span>
          <button type="button" onClick={() => setBatchResult(null)} aria-label={t('registri.closeMsg')}>
            <X size={16} />
          </button>
        </div>
      )}

      <div className="admin-table-meta">
        <span>
          <span className="tabular">{t('registri.meta.showing', { shown: visibleDocs.length, total: mockDocuments.length })}</span>
          {statusFilter !== 'Semua' && <> · {t('registri.meta.status')} <strong>{tStatus(statusFilter)}</strong></>}
          {topicFilter !== 'Semua' && <> · {t('registri.meta.topic')} <strong>{t(`topic.${topicFilter}`)}</strong></>}
          {q && <> · {t('registri.meta.search')} <strong>&ldquo;{q}&rdquo;</strong></>}
        </span>
        {(statusFilter !== 'Semua' || topicFilter !== 'Semua' || q) && (
          <button type="button" className="admin-link-btn" onClick={() => { setStatusFilter('Semua'); setTopicFilter('Semua'); setQ(''); }}>
            {t('registri.clearFilter')}
          </button>
        )}
      </div>

      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t('registri.th.doc')}</th>
              <th>{t('registri.th.category')}</th>
              <th>{t('registri.th.versionYear')}</th>
              <th>{t('registri.th.validity')}</th>
              <th>{t('registri.th.uploader') || 'Penginput'}</th>
              <th>{t('registri.th.status')}</th>
              <th>{t('registri.th.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {loading && mockDocuments.length === 0 && (
              [0, 1, 2].map(row => (
                <tr key={`skeleton-${row}`} className="admin-row-skeleton">
                  <td colSpan={7}><span className="skeleton-bar" /></td>
                </tr>
              ))
            )}
            {!loading && visibleDocs.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <div className="admin-empty-state">
                    <FileSearch size={32} color="var(--text-muted)" />
                    <h4>{mockDocuments.length === 0 ? t('registri.empty.title') : t('registri.empty.noMatch')}</h4>
                    <p>
                      {mockDocuments.length === 0
                        ? t('registri.empty.text')
                        : t('registri.empty.noMatchText')}
                    </p>
                    {mockDocuments.length === 0 ? (
                      <button className="admin-btn-primary" onClick={() => { setForm(emptyForm); setFile(null); setModalType('tambah'); }}>
                        <Upload size={16} style={{ marginRight: '6px' }} /> {t('registri.btn.add')}
                      </button>
                    ) : (
                      <button type="button" className="admin-link-btn" onClick={() => { setStatusFilter('Semua'); setTopicFilter('Semua'); setQ(''); }}>
                        {t('registri.clearFilter')}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
            {visibleDocs.map((doc) => (
              <tr key={doc.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                     <FileText size={16} color="var(--primary)" style={{ flexShrink: 0 }} />
                     <strong style={{ fontSize: '13px', lineHeight: 1.4 }}>{doc.name}</strong>
                     {doc.fileType === 'docx' && <span className="registri-type-tag" title={t('registri.wordTagTitle')}>{t('registri.wordTag')}</span>}
                  </div>
                </td>
                <td>
                  <div>{doc.category}</div>
                  <span className={`registri-topic-chip is-${doc.topic || 'akademik'}`}>{t(`topic.${doc.topic || 'akademik'}`)}</span>
                </td>
                <td>
                  <div style={{ fontSize: '12px', fontWeight: 600 }}>{doc.version}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{doc.year}</div>
                </td>
                <td><ValidityCell doc={doc} /></td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="registri-uploader-badge">
                      {(doc.uploaderName || 'A').slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>{doc.uploaderName || 'Admin Akademik'}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{doc.created || doc.updated || '-'}</div>
                    </div>
                  </div>
                </td>
                <td>{getStatusBadge(doc.status)}</td>
                <td>
                  <div className="admin-table-actions">
                    <button className="action-btn" title={t('registri.act.view')} aria-label={t('registri.act.view')} onClick={() => openDetail(doc)}><Eye size={16} /></button>
                    <button className="action-btn" title={t('registri.act.edit')} aria-label={t('registri.act.edit')} onClick={() => openEdit(doc)}><Edit2 size={16} /></button>
                    {doc.status !== 'Kedaluwarsa' && doc.status !== 'Dicabut' && doc.status !== 'Tidak Berlaku' && (
                       <button className="action-btn" title={t('registri.act.revoke')} aria-label={t('registri.act.revoke')} onClick={() => revoke(doc)}><Archive size={16} /></button>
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
