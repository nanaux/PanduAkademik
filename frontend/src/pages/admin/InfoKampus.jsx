import React, { useEffect, useRef, useState } from 'react';
import {
  Upload, FileText, Image as ImageIcon, Megaphone, CalendarDays, MapPin, Sparkles, AlertCircle, CheckCircle2,
  X, ExternalLink, RefreshCw, Send, EyeOff, Trash2, Save, ZoomIn, Loader2, ShieldAlert, Search,
} from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './info-kampus.css';
import { api, auth, fileUrl } from '../../api/client';
import { TOPICS, useI18n } from '../../i18n';
import { STAGES, TIMELINE, LEVELS, stageLabel } from '../../config/stages';
import { limitHint, UPLOAD_LIMITS, validateFile } from '../../config/uploads';
import PandaMascot from '../../components/mascot/PandaMascot';

/* Info Kampus (admin): poster dari Instagram UNP / teks pengumuman -> AI membaca -> admin memeriksa -> terbitkan.
   Kontrak API: backend app/api/events.py. */
const KINDS = ['seminar', 'webinar', 'workshop', 'kuliah_umum', 'pelatihan', 'lomba', 'wawancara', 'hasil',
  'pengumuman', 'berita', 'lainnya'];
const MODES = ['offline', 'online', 'hybrid'];
const STATUS_TABS = ['all', 'draf', 'terbit', 'past', 'arsip'];

const posterSrc = (ev) => (ev?.poster_url
  ? `${fileUrl(ev.poster_url)}?token=${encodeURIComponent(auth.token || '')}` : null);

const toForm = (ev) => ({
  title: ev.title || '', topic: ev.topic || 'berita', kind: ev.kind || 'lainnya', content: ev.content || '',
  summary_id: ev.summary_id || '', summary_en: ev.summary_en || '', summary_zh: ev.summary_zh || '',
  start_date: ev.start_date || '', start_time: ev.start_time || '', end_date: ev.end_date || '', end_time: ev.end_time || '',
  location: ev.location || '', mode: ev.mode || 'offline', organizer: ev.organizer || '',
  registration_url: ev.registration_url || '', fee: ev.fee || '', source_url: ev.source_url || '',
  expires_date: ev.expires_date || '',
  stage: ev.stage_admin || '', level: ev.level_admin || '', program: ev.program_admin || '',
  _auto: { stage: ev.stage, level: ev.level, program: ev.program },
});

/* Kosong -> null supaya backend memakai nilai otomatis (tanggal) / sehari penuh (jam mulai ''). */
const toPatch = ({ _auto, ...f }) => ({
  ...f,
  stage: (STAGES[f.topic] || []).includes(f.stage) ? f.stage : '',
  start_date: f.start_date || null,
  start_time: f.start_time || '',
  end_date: f.end_date || null,
  end_time: f.end_time || null,
  expires_date: f.expires_date || null,
});

const InfoKampusAdmin = () => {
  const { t, lang } = useI18n();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [topicFilter, setTopicFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  /* Tambah info */
  const [addTab, setAddTab] = useState('poster');
  const [addOpen, setAddOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [batchTopic, setBatchTopic] = useState('');
  const [batchSource, setBatchSource] = useState('');
  const [queue, setQueue] = useState([]);           // [{ key, name, state: wait|reading|done|error, msg }]
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pasted, setPasted] = useState('');
  const fileRef = useRef(null);

  /* Editor */
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [sumTab, setSumTab] = useState('id');
  const [busy, setBusy] = useState('');              // '' | save | read | publish | unpublish | delete
  const [editError, setEditError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [zoom, setZoom] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const syncInstagram = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const r = await api('/api/events/ig-sync', { method: 'POST' });
      const n = (r.inbox_added || 0) + (r.graph_added || 0);
      setNotice({ tone: r.errors && r.errors.length ? 'error' : 'success',
                  text: t(n ? 'ainfo.ig.done' : 'ainfo.ig.none', { n, inbox: r.inbox_added || 0, graph: r.graph_added || 0 })
                        + (r.graph_enabled ? '' : ' ' + t('ainfo.ig.graphOff'))
                        + (r.errors && r.errors.length ? ' ' + t('ainfo.ig.errors', { msg: r.errors[0] }) : '') });
      if (n) load();
    } catch (e) {
      setNotice({ tone: 'error', text: t('ainfo.ig.fail', { error: e.message }) });
    } finally {
      setSyncing(false);
    }
  };

  const load = () => {
    const p = new URLSearchParams();
    if (topicFilter !== 'all') p.set('topic', topicFilter);
    if (statusFilter === 'past') p.set('when', 'past');
    else if (statusFilter !== 'all') p.set('status', statusFilter);
    setLoading(true);
    return api(`/api/events${p.toString() ? `?${p}` : ''}`)
      .then(setEvents)
      .catch(e => setNotice({ tone: 'error', text: t('ainfo.loadError', { error: e.message }) }))
      .finally(() => setLoading(false));
  };
  // lang: when_text & ringkasan dari server ikut bahasa admin
  useEffect(() => { load(); }, [topicFilter, statusFilter, lang]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { if (zoom) setZoom(false); else if (editing) closeEditor(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* ---------- Unggah ---------- */
  const batchForm = () => {
    const fd = new FormData();
    if (batchTopic) fd.append('topic', batchTopic);
    if (batchSource.trim()) fd.append('source_url', batchSource.trim());
    return fd;
  };

  const uploadPosters = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length || uploading) return;
    const items = files.map((f, i) => {
      const v = validateFile(f, 'poster');
      return { key: `${Date.now()}-${i}`, name: f.name, file: f, state: v.ok ? 'wait' : 'error', msg: v.ok ? '' : v.message };
    });
    setQueue(items);
    setUploading(true);
    let created = 0;
    let firstEvent = null;
    for (const item of items) {
      if (item.state === 'error') continue;
      setQueue(q => q.map(x => (x.key === item.key ? { ...x, state: 'reading' } : x)));
      try {
        const fd = batchForm();
        fd.append('file', item.file);
        const ev = await api('/api/events', { method: 'POST', form: fd });
        created += 1;
        firstEvent = firstEvent || ev;
        setQueue(q => q.map(x => (x.key === item.key ? { ...x, state: 'done', msg: ev.title || t('ainfo.untitled') } : x)));
      } catch (e) {
        setQueue(q => q.map(x => (x.key === item.key ? { ...x, state: 'error', msg: e.message } : x)));
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
    if (created) {
      setNotice({ tone: 'success', text: t('ainfo.upload.done', { n: created }) });
      await load();
      if (created === 1 && firstEvent) openEditor(firstEvent);
    }
  };

  const submitText = async (e) => {
    e.preventDefault();
    if (uploading) return;
    if (pasted.trim().length < 10) { setNotice({ tone: 'error', text: t('ainfo.text.tooShort') }); return; }
    setUploading(true);
    setQueue([{ key: 'text', name: t('ainfo.text.item'), state: 'reading', msg: '' }]);
    try {
      const fd = batchForm();
      fd.append('text', pasted.trim());
      const ev = await api('/api/events', { method: 'POST', form: fd });
      setQueue([{ key: 'text', name: t('ainfo.text.item'), state: 'done', msg: ev.title || t('ainfo.untitled') }]);
      setPasted('');
      setNotice({ tone: 'success', text: t('ainfo.upload.done', { n: 1 }) });
      await load();
      openEditor(ev);
    } catch (err) {
      setQueue([{ key: 'text', name: t('ainfo.text.item'), state: 'error', msg: err.message }]);
    } finally {
      setUploading(false);
    }
  };

  /* ---------- Editor ---------- */
  const openEditor = (ev) => {
    setEditing(ev);
    setForm(toForm(ev));
    setSumTab(lang === 'en' || lang === 'zh' ? lang : 'id');
    setEditError('');
    setConfirmDelete(false);
  };
  const closeEditor = () => { setEditing(null); setForm(null); setZoom(false); };
  const setField = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const replaceEvent = (ev) => {
    setEvents(list => list.map(x => (x.id === ev.id ? ev : x)));
    setEditing(ev);
  };

  const save = async (quiet = false) => {
    setBusy('save');
    setEditError('');
    try {
      const ev = await api(`/api/events/${editing.id}`, { method: 'PATCH', body: toPatch(form) });
      replaceEvent(ev);
      setForm(toForm(ev));
      if (!quiet) setNotice({ tone: 'success', text: t('ainfo.saved', { title: ev.title || t('ainfo.untitled') }) });
      return ev;
    } catch (e) {
      setEditError(e.message);
      return null;
    } finally {
      setBusy('');
    }
  };

  const action = async (kind) => {
    if (kind === 'publish') {
      const saved = await save(true);       // simpan perubahan dulu, lalu terbitkan
      if (!saved) return;
    }
    setBusy(kind);
    setEditError('');
    try {
      const path = { publish: 'publish', unpublish: 'unpublish', read: 'read' }[kind];
      const ev = await api(`/api/events/${editing.id}/${path}`, { method: 'POST' });
      replaceEvent(ev);
      setForm(toForm(ev));
      const msg = { publish: 'ainfo.published', unpublish: 'ainfo.unpublished', read: 'ainfo.reread' }[kind];
      setNotice({ tone: 'success', text: t(msg, { title: ev.title || t('ainfo.untitled') }) });
      if (kind !== 'read') load();
    } catch (e) {
      setEditError(e.message);
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await api(`/api/events/${editing.id}`, { method: 'DELETE' });
      setNotice({ tone: 'success', text: t('ainfo.deleted', { title: editing.title || t('ainfo.untitled') }) });
      setEvents(list => list.filter(x => x.id !== editing.id));
      closeEditor();
    } catch (e) {
      setEditError(e.message);
    } finally {
      setBusy('');
      setConfirmDelete(false);
    }
  };

  /* ---------- Tampilan kecil ---------- */
  const statusBadge = (ev) => {
    const tone = { draf: 'warning', terbit: 'success', arsip: 'neutral' }[ev.status] || 'neutral';
    return <span className={`admin-status-badge ${tone}`}>{t(`ainfo.status.${ev.status}`)}</span>;
  };
  const aiBadge = (ev) => {
    if (ev.ai_status === 'selesai') return <span className="ik-chip ai-ok"><Sparkles size={12} aria-hidden="true" /> {t('ainfo.ai.selesai')}</span>;
    if (ev.ai_status === 'gagal') return <span className="ik-chip ai-fail"><AlertCircle size={12} aria-hidden="true" /> {t('ainfo.ai.gagal')}</span>;
    if (ev.ai_status === 'manual') return <span className="ik-chip ai-manual">{t('ainfo.ai.manual')}</span>;
    return null;
  };
  const HERO_TEXT = {
    id: { total: 'Total info', live: 'Sudah terbit', draft: 'Draf', past: 'Sudah lewat', steps: ['Unggah poster', 'AI membaca', 'Anda periksa', 'Terbitkan'] },
    en: { total: 'Total items', live: 'Published', draft: 'Drafts', past: 'Past', steps: ['Upload poster', 'AI reads it', 'You review', 'Publish'] },
    zh: { total: '全部信息', live: '已发布', draft: '草稿', past: '已过期', steps: ['上传海报', 'AI 识别', '人工审核', '发布'] },
  };
  const heroText = HERO_TEXT[lang] || HERO_TEXT.id;
  const UI = ({
    id: { add: 'Tambah info baru', close: 'Tutup', search: 'Cari judul info…', none: 'Tidak ada info yang cocok.', clear: 'Hapus pencarian' },
    en: { add: 'Add new post', close: 'Close', search: 'Search posts…', none: 'No posts match your search.', clear: 'Clear search' },
    zh: { add: '添加新信息', close: '关闭', search: '搜索标题…', none: '没有匹配的信息。', clear: '清除搜索' },
  })[lang] || {};
  const showAdd = addOpen || queue.length > 0 || (!loading && events.length === 0);
  const needle = search.trim().toLowerCase();
  const visibleEvents = needle ? events.filter(ev => `${ev.title || ''} ${ev.content || ''}`.toLowerCase().includes(needle)) : events;
  const firstLine = (s) => (s || '').split('\n').map(x => x.trim()).find(Boolean) || '';

  return (
    <div className="admin-page-container ik-page">
      <div className="admin-page-header-row">
        <div className="admin-page-header">
          <h2>{t('ainfo.title')}</h2>
          <p className="subtitle">{t('ainfo.subtitle')}</p>
        </div>
        <button type="button" className="ik-sync-btn" onClick={syncInstagram} disabled={syncing} title={t('ainfo.ig.hint')}>
          {syncing ? t('ainfo.ig.running') : t('ainfo.ig.button')}
        </button>

        <div className="ik-hero-extra">
          <ul className="ik-hero-stats" aria-label="Ringkasan Info Kampus">
            {[
              { n: events.length, label: heroText.total, icon: Megaphone, tone: 'blue' },
              { n: events.filter(e => e.status === 'terbit').length, label: heroText.live, icon: CheckCircle2, tone: 'green' },
              { n: events.filter(e => e.status === 'draf').length, label: heroText.draft, icon: FileText, tone: 'amber' },
              { n: events.filter(e => e.is_past).length, label: heroText.past, icon: CalendarDays, tone: 'violet' },
            ].map(({ n, label, icon: Icon, tone }) => (
              <li key={label} className={`ik-hero-stat is-${tone}`}>
                <span className="ik-hero-stat-ic"><Icon size={16} aria-hidden="true" /></span>
                <span className="ik-hero-stat-n tabular">{loading ? '–' : n}</span>
                <span className="ik-hero-stat-l">{label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {notice && (
        <div className={`admin-banner ${notice.tone}`} role="status">
          {notice.tone === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{notice.text}</span>
          <button type="button" className="ik-banner-close" onClick={() => setNotice(null)} aria-label={t('common.close')}><X size={14} /></button>
        </div>
      )}

      {/* ---------- Tambah info ---------- */}
      <section className="ik-add" aria-labelledby="ik-add-title">
        <div className="ik-add-head">
          <h3 id="ik-add-title">{t('ainfo.add.title')}</h3>
          {!showAdd && (
            <button type="button" className="ik-add-toggle" onClick={() => setAddOpen(true)} aria-expanded="false">
              <Upload size={15} aria-hidden="true" /> {UI.add}
            </button>
          )}
          {showAdd && (
          <div className="ik-tabs" role="tablist" aria-label={t('ainfo.add.title')}>
            <button type="button" role="tab" aria-selected={addTab === 'poster'} className={addTab === 'poster' ? 'is-on' : ''} onClick={() => setAddTab('poster')}>
              <ImageIcon size={15} /> {t('ainfo.add.tabPoster')}
            </button>
            <button type="button" role="tab" aria-selected={addTab === 'text'} className={addTab === 'text' ? 'is-on' : ''} onClick={() => setAddTab('text')}>
              <FileText size={15} /> {t('ainfo.add.tabText')}
            </button>
          </div>
          )}
          {showAdd && addOpen && queue.length === 0 && events.length > 0 && (
            <button type="button" className="ik-icon-btn ik-add-close" onClick={() => setAddOpen(false)} aria-label={UI.close}><X size={16} /></button>
          )}
        </div>
        {showAdd && (<>

        <div className="ik-add-options">
          <div className="ik-field">
            <label htmlFor="ik-batch-topic">{t('ainfo.field.topic')}</label>
            <select id="ik-batch-topic" className="form-input" value={batchTopic} onChange={e => setBatchTopic(e.target.value)}>
              <option value="">{t('ainfo.add.topicAuto')}</option>
              {TOPICS.map(tp => <option key={tp} value={tp}>{t(`topic.${tp}`)}</option>)}
            </select>
          </div>
          <div className="ik-field ik-grow">
            <label htmlFor="ik-batch-source">{t('ainfo.add.source')}</label>
            <input id="ik-batch-source" className="form-input" type="url" inputMode="url" placeholder="https://www.instagram.com/p/…"
                   value={batchSource} onChange={e => setBatchSource(e.target.value)} />
          </div>
        </div>

        {addTab === 'poster' ? (
          <div
            className={`ik-drop${dragging ? ' is-dragging' : ''}${uploading ? ' is-busy' : ''}`}
            role="button"
            tabIndex={0}
            aria-label={t('ainfo.add.dropAria')}
            onClick={() => !uploading && fileRef.current?.click()}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !uploading) { e.preventDefault(); fileRef.current?.click(); } }}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); uploadPosters(e.dataTransfer.files); }}
          >
            <Upload size={28} color="var(--text-muted)" aria-hidden="true" />
            <p className="ik-drop-title">{t('ainfo.add.drop')}</p>
            <span className="ik-drop-hint">{limitHint('poster')} · {t('ainfo.add.multi')}</span>
            <input ref={fileRef} type="file" hidden multiple accept={UPLOAD_LIMITS.poster.accept}
                   onChange={e => uploadPosters(e.target.files)} />
          </div>
        ) : (
          <form className="ik-text-form" onSubmit={submitText}>
            <label htmlFor="ik-paste" className="sr-only">{t('ainfo.add.tabText')}</label>
            <textarea id="ik-paste" className="form-input" rows={7} value={pasted} onChange={e => setPasted(e.target.value)}
                      placeholder={t('ainfo.text.placeholder')} />
            <div className="ik-text-actions">
              <span className="ik-drop-hint">{t('ainfo.text.hint')}</span>
              <button type="submit" className="admin-btn-primary" disabled={uploading}>
                {uploading ? <Loader2 size={16} className="ik-spin" /> : <Sparkles size={16} />} {t('ainfo.text.submit')}
              </button>
            </div>
          </form>
        )}

        {queue.length > 0 && (
          <ul className="ik-queue" aria-live="polite">
            {queue.map(item => (
              <li key={item.key} className={`ik-queue-item is-${item.state}`}>
                {item.state === 'reading' && <PandaMascot mood="reading-own" size={44} />}
                {item.state === 'done' && <CheckCircle2 size={18} className="ik-ok" aria-hidden="true" />}
                {item.state === 'error' && <AlertCircle size={18} className="ik-err" aria-hidden="true" />}
                {item.state === 'wait' && <span className="ik-dot" aria-hidden="true" />}
                <span className="ik-queue-text">
                  <strong>{item.name}</strong>
                  <span>{item.state === 'reading' ? t('ainfo.upload.reading')
                    : item.state === 'wait' ? t('ainfo.upload.waiting')
                      : item.state === 'done' ? t('ainfo.upload.itemDone', { title: item.msg }) : item.msg}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        </>)}
      </section>

      {/* ---------- Filter ---------- */}
      <div className="ik-filters">
        <div className="ik-search">
          <Search size={15} aria-hidden="true" />
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={UI.search} aria-label={UI.search} />
          {search && <button type="button" onClick={() => setSearch('')} aria-label={UI.clear}><X size={14} /></button>}
        </div>
        <div className="ik-chips" role="group" aria-label={t('ainfo.filter.topic')}>
          {['all', ...TOPICS].map(tp => (
            <button key={tp} type="button" aria-pressed={topicFilter === tp} className={`ik-filter-chip${topicFilter === tp ? ' is-on' : ''}`}
                    onClick={() => setTopicFilter(tp)}>
              {tp === 'all' ? t('common.all') : t(`topic.${tp}`)}
            </button>
          ))}
        </div>
        <div className="ik-tabs ik-status-tabs" role="tablist" aria-label={t('ainfo.filter.status')}>
          {STATUS_TABS.map(st => (
            <button key={st} type="button" role="tab" aria-selected={statusFilter === st} className={statusFilter === st ? 'is-on' : ''}
                    onClick={() => setStatusFilter(st)}>
              {t(`ainfo.tab.${st}`)}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- Daftar ---------- */}
      {loading ? (
        <div className="ik-grid">
          {[0, 1, 2].map(i => <div key={i} className="ik-card ik-skeleton" aria-hidden="true"><div className="skeleton-bar" /></div>)}
        </div>
      ) : events.length === 0 ? (
        <div className="admin-empty-state">
          <Megaphone size={36} color="var(--text-muted)" aria-hidden="true" />
          <h3>{t('ainfo.empty.title')}</h3>
          <p>{t('ainfo.empty.text')}</p>
        </div>
      ) : visibleEvents.length === 0 ? (
        <div className="admin-empty-state">
          <Search size={32} color="var(--text-muted)" aria-hidden="true" />
          <p>{UI.none}</p>
        </div>
      ) : (
        <div className="ik-grid">
          {visibleEvents.map(ev => (
            <button key={ev.id} type="button" className="ik-card" onClick={() => openEditor(ev)}>
              <div className="ik-thumb">
                {ev.poster_url ? (
                  <img src={posterSrc(ev)} alt="" loading="lazy" />
                ) : (
                  <div className="ik-thumb-text">
                    <FileText size={22} aria-hidden="true" />
                    <span>{firstLine(ev.content) || t('ainfo.textPost')}</span>
                  </div>
                )}
                <span className="ik-thumb-badges">
                  {statusBadge(ev)}
                  {ev.is_past && <span className="admin-status-badge neutral">{t('ainfo.past')}</span>}
                </span>
              </div>
              <div className="ik-card-body">
                <span className="ik-card-chips">
                  <span className="ik-chip topic">{t(`topic.${ev.topic}`)}</span>
                  <span className="ik-chip">{t(`kind.${ev.kind}`)}</span>
                  {ev.start_at && <span className={`ik-chip mode-${ev.mode}`}>{t(`mode.${ev.mode}`)}</span>}
                </span>
                <strong className="ik-card-title">{ev.title || t('ainfo.untitled')}</strong>
                <span className="ik-meta"><CalendarDays size={13} aria-hidden="true" /> {ev.when_text || t('ainfo.noDate')}</span>
                {ev.location && <span className="ik-meta"><MapPin size={13} aria-hidden="true" /> {ev.location}</span>}
                <span className="ik-card-foot">{aiBadge(ev)}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* ---------- Editor ---------- */}
      {editing && form && (
        <div className="ik-overlay" onClick={closeEditor}>
          <aside className="ik-editor" role="dialog" aria-modal="true" aria-labelledby="ik-editor-title" onClick={e => e.stopPropagation()}>
            <header className="ik-editor-head">
              <div>
                <h3 id="ik-editor-title">{editing.title || t('ainfo.untitled')}</h3>
                <span className="ik-card-chips">{statusBadge(editing)} {aiBadge(editing)}
                  {editing.is_past && <span className="admin-status-badge neutral">{t('ainfo.past')}</span>}</span>
              </div>
              <button type="button" className="ik-icon-btn" onClick={closeEditor} aria-label={t('common.close')}><X size={18} /></button>
            </header>

            <div className="ik-editor-body">
              <div className="ik-preview">
                {editing.poster_url ? (
                  <button type="button" className="ik-preview-img" onClick={() => setZoom(true)} aria-label={t('ainfo.zoom')}>
                    <img src={posterSrc(editing)} alt={editing.title || t('ainfo.poster')} />
                    <span className="ik-zoom-hint"><ZoomIn size={14} /> {t('ainfo.zoom')}</span>
                  </button>
                ) : (
                  <div className="ik-preview-text"><FileText size={20} aria-hidden="true" /> {t('ainfo.textPost')}</div>
                )}
              </div>

              <div className="ik-form">
                {editing.ai_note && (
                  <div className="admin-banner warning"><AlertCircle size={16} /><span>{editing.ai_note}</span></div>
                )}
                {form.kind === 'hasil' && (
                  <div className="admin-banner warning ik-privacy"><ShieldAlert size={16} /><span>{t('ainfo.privacy')}</span></div>
                )}

                <div className="ik-field">
                  <label htmlFor="ik-title">{t('ainfo.field.title')}</label>
                  <input id="ik-title" className="form-input" value={form.title} maxLength={300} onChange={setField('title')} />
                </div>

                <div className="ik-row3">
                  <div className="ik-field">
                    <label htmlFor="ik-topic">{t('ainfo.field.topic')}</label>
                    <select id="ik-topic" className="form-input" value={form.topic} onChange={setField('topic')}>
                      {TOPICS.map(tp => <option key={tp} value={tp}>{t(`topic.${tp}`)}</option>)}
                    </select>
                  </div>
                  <div className="ik-field">
                    <label htmlFor="ik-kind">{t('ainfo.field.kind')}</label>
                    <select id="ik-kind" className="form-input" value={form.kind} onChange={setField('kind')}>
                      {KINDS.map(k => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}
                    </select>
                  </div>
                  <div className="ik-field">
                    <label htmlFor="ik-mode">{t('ainfo.field.mode')}</label>
                    <select id="ik-mode" className="form-input" value={form.mode} onChange={setField('mode')}>
                      {MODES.map(m => <option key={m} value={m}>{t(`mode.${m}`)}</option>)}
                    </select>
                  </div>
                </div>

                <div className="ik-row3">
                  {STAGES[form.topic] && (
                    <div className="ik-field">
                      <label htmlFor="ik-stage">{t('ainfo.field.stage')}</label>
                      <select id="ik-stage" className="form-input" value={(STAGES[form.topic] || []).includes(form.stage) ? form.stage : ''}
                              onChange={setField('stage')}>
                        <option value="">{form._auto?.stage && form.topic === editing?.topic
                          ? t('ainfo.auto', { v: stageLabel(t, form.topic, form._auto.stage) }) : t('ainfo.autoNone')}</option>
                        {STAGES[form.topic].map(st => <option key={st} value={st}>{stageLabel(t, form.topic, st)}</option>)}
                      </select>
                    </div>
                  )}
                  {form.kind === 'hasil' && form.topic !== 'beasiswa' && (
                    <div className="ik-field">
                      <label htmlFor="ik-level">{t('ainfo.field.level')}</label>
                      <select id="ik-level" className="form-input" value={form.level} onChange={setField('level')}>
                        <option value="">{form._auto?.level ? t('ainfo.auto', { v: t(`level.${form._auto.level}`) }) : t('ainfo.autoNone')}</option>
                        {LEVELS.map(lv => <option key={lv} value={lv}>{t(`level.${lv}`)}</option>)}
                      </select>
                    </div>
                  )}
                  {TIMELINE[form.topic] && (
                    <div className="ik-field">
                      <label htmlFor="ik-program">{t('ainfo.field.program')}</label>
                      <input id="ik-program" className="form-input" value={form.program} maxLength={200} onChange={setField('program')}
                             placeholder={form._auto?.program || 'Beasiswa Bank Indonesia 2026'} title={t('ainfo.programHint')} />
                    </div>
                  )}
                </div>

                <fieldset className="ik-fieldset">
                  <legend>{t('ainfo.field.schedule')}</legend>
                  <div className="ik-row4">
                    <div className="ik-field">
                      <label htmlFor="ik-sd">{t('ainfo.field.startDate')}</label>
                      <input id="ik-sd" type="date" className="form-input" value={form.start_date} onChange={setField('start_date')} />
                    </div>
                    <div className="ik-field">
                      <label htmlFor="ik-st">{t('ainfo.field.startTime')}</label>
                      <input id="ik-st" type="time" className="form-input" value={form.start_time} onChange={setField('start_time')} />
                    </div>
                    <div className="ik-field">
                      <label htmlFor="ik-ed">{t('ainfo.field.endDate')}</label>
                      <input id="ik-ed" type="date" className="form-input" value={form.end_date} onChange={setField('end_date')} />
                    </div>
                    <div className="ik-field">
                      <label htmlFor="ik-et">{t('ainfo.field.endTime')}</label>
                      <input id="ik-et" type="time" className="form-input" value={form.end_time} onChange={setField('end_time')} />
                    </div>
                  </div>
                  <p className="ik-hint">{t('ainfo.hint.time')}</p>
                </fieldset>

                <div className="ik-row2">
                  <div className="ik-field">
                    <label htmlFor="ik-loc">{t('ainfo.field.location')}</label>
                    <input id="ik-loc" className="form-input" value={form.location} maxLength={300} onChange={setField('location')} />
                  </div>
                  <div className="ik-field">
                    <label htmlFor="ik-org">{t('ainfo.field.organizer')}</label>
                    <input id="ik-org" className="form-input" value={form.organizer} maxLength={300} onChange={setField('organizer')} />
                  </div>
                  <div className="ik-field">
                    <label htmlFor="ik-reg">{t('ainfo.field.registration')}</label>
                    <input id="ik-reg" type="url" className="form-input" placeholder="https://" value={form.registration_url} onChange={setField('registration_url')} />
                  </div>
                  <div className="ik-field">
                    <label htmlFor="ik-fee">{t('ainfo.field.fee')}</label>
                    <input id="ik-fee" className="form-input" value={form.fee} maxLength={120} placeholder={t('ainfo.field.feePh')} onChange={setField('fee')} />
                  </div>
                  <div className="ik-field">
                    <label htmlFor="ik-src">{t('ainfo.field.source')}</label>
                    <input id="ik-src" type="url" className="form-input" placeholder="https://www.instagram.com/p/…" value={form.source_url} onChange={setField('source_url')} />
                  </div>
                  <div className="ik-field">
                    <label htmlFor="ik-exp">{t('ainfo.field.expires')}</label>
                    <input id="ik-exp" type="date" className="form-input" value={form.expires_date} onChange={setField('expires_date')} />
                  </div>
                </div>
                <p className="ik-hint">{t('ainfo.hint.expires')}</p>

                <div className="ik-field">
                  <span className="ik-label">{t('ainfo.field.summary')}</span>
                  <div className="ik-tabs ik-sum-tabs" role="tablist" aria-label={t('ainfo.field.summary')}>
                    {[['id', 'ID'], ['en', 'EN'], ['zh', '中文']].map(([code, label]) => (
                      <button key={code} type="button" role="tab" aria-selected={sumTab === code} className={sumTab === code ? 'is-on' : ''}
                              onClick={() => setSumTab(code)}>{label}</button>
                    ))}
                  </div>
                  <label htmlFor="ik-sum" className="sr-only">{t('ainfo.field.summary')} ({sumTab})</label>
                  <textarea id="ik-sum" className="form-input" rows={3} value={form[`summary_${sumTab}`]} onChange={setField(`summary_${sumTab}`)} />
                </div>

                <div className="ik-field">
                  <label htmlFor="ik-content">{t('ainfo.field.content')}</label>
                  <textarea id="ik-content" className="form-input" rows={6} value={form.content} onChange={setField('content')} />
                  <p className="ik-hint">{t('ainfo.hint.content')}</p>
                </div>

                {editError && <p className="form-error" role="alert"><AlertCircle size={14} /> {editError}</p>}
              </div>
            </div>

            <footer className="ik-editor-foot">
              {confirmDelete ? (
                <div className="ik-confirm" role="alert">
                  <span>{t('ainfo.confirmDelete')}</span>
                  <button type="button" className="ik-btn danger" onClick={remove} disabled={!!busy}>
                    {busy === 'delete' ? <Loader2 size={15} className="ik-spin" /> : <Trash2 size={15} />} {t('common.delete')}
                  </button>
                  <button type="button" className="ik-btn ghost" onClick={() => setConfirmDelete(false)}>{t('common.cancel')}</button>
                </div>
              ) : (
                <>
                  <button type="button" className="ik-btn ghost danger-text" onClick={() => setConfirmDelete(true)} disabled={!!busy}>
                    <Trash2 size={15} /> {t('common.delete')}
                  </button>
                  {editing.source_url && (
                    <a className="ik-btn ghost" href={editing.source_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={15} /> {t('ainfo.openSource')}
                    </a>
                  )}
                  <span className="ik-foot-spacer" />
                  <button type="button" className="ik-btn ghost" onClick={() => action('read')} disabled={!!busy}>
                    {busy === 'read' ? <Loader2 size={15} className="ik-spin" /> : <RefreshCw size={15} />} {t('ainfo.reread.btn')}
                  </button>
                  <button type="button" className="ik-btn" onClick={() => save(false)} disabled={!!busy}>
                    {busy === 'save' ? <Loader2 size={15} className="ik-spin" /> : <Save size={15} />} {t('common.save')}
                  </button>
                  {editing.status === 'terbit' ? (
                    <button type="button" className="ik-btn" onClick={() => action('unpublish')} disabled={!!busy}>
                      {busy === 'unpublish' ? <Loader2 size={15} className="ik-spin" /> : <EyeOff size={15} />} {t('ainfo.unpublish')}
                    </button>
                  ) : (
                    <button type="button" className="admin-btn-primary" onClick={() => action('publish')} disabled={!!busy}>
                      {busy === 'publish' ? <Loader2 size={15} className="ik-spin" /> : <Send size={15} />} {t('ainfo.publish')}
                    </button>
                  )}
                </>
              )}
            </footer>
          </aside>
        </div>
      )}

      {zoom && editing?.poster_url && (
        <div className="ik-lightbox" role="dialog" aria-modal="true" aria-label={t('ainfo.poster')} onClick={() => setZoom(false)}>
          <img src={posterSrc(editing)} alt={editing.title || t('ainfo.poster')} />
          <button type="button" className="ik-icon-btn ik-lightbox-close" onClick={() => setZoom(false)} aria-label={t('common.close')}><X size={20} /></button>
        </div>
      )}
    </div>
  );
};

export default InfoKampusAdmin;
