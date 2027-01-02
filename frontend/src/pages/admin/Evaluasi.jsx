import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Target, Search, Filter, BarChart4, Play, Upload, AlertCircle, CheckCircle2,
  ChevronDown, X, ClipboardList, RefreshCw, BookOpen, Check, AlertTriangle, FileText, XCircle, Quote,
} from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './Evaluasi.css';
import TrendLine from '../../components/charts/TrendLine';
import { api } from '../../api/client';
import { formatWhen } from '../../utils/time';
import { useI18n, t as tr } from '../../i18n';

/* Charter targets - the same numbers scripts/ragas_eval.py checks against. */
const METRICS = [
  { key: 'answer_accuracy', title: 'eval.m.answer', target: 0.85, missing: 'eval.m.answerMissing' },
  { key: 'citation_accuracy', title: 'eval.m.citation', target: 0.90, missing: 'eval.m.citationMissing' },
  { key: 'refusal_accuracy', title: 'eval.m.refusal', target: 0.90, missing: 'eval.m.refusalMissing' },
  { key: 'faithfulness', title: 'eval.m.faithfulness', target: 0.85, missing: 'eval.m.faithfulnessMissing' },
];

const pct = v => (v === null || v === undefined ? null : Math.round(v * 1000) / 10);

const tone = (value, target) => {
  if (value === null || value === undefined) return 'neutral';
  if (value >= target) return 'success';
  if (value >= target - 0.1) return 'warning';
  return 'danger';
};

/* What one question's latest result means, in words a reviewer can act on. */
function verdict(result, question) {
  if (!result) return { label: tr('eval.v.untested'), tone: 'neutral', ok: null };
  if (question.should_refuse) {
    return result.refused
      ? { label: tr('eval.v.rightRefusal'), tone: 'success', ok: true }
      : { label: tr('eval.v.shouldRefuse'), tone: 'danger', ok: false };
  }
  if (result.refused) return { label: tr('eval.v.wrongRefusal'), tone: 'danger', ok: false };
  if (result.citation_correct === false) return { label: tr('eval.v.citationMiss'), tone: 'warning', ok: false };
  return { label: tr('eval.v.answered'), tone: 'success', ok: true };
}

const Evaluasi = () => {
  const { t } = useI18n();
  const [runs, setRuns] = useState([]);
  const [latest, setLatest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('Semua');
  const [openRow, setOpenRow] = useState(null);
  const csvRef = useRef(null);

  const load = async () => {
    setLoading(true);
    try {
      const [r, qs, s] = await Promise.all([
        api('/api/eval/runs'),
        api('/api/eval/questions'),
        api('/api/dashboard/summary'),
      ]);
      setRuns(r);
      setQuestions(qs);
      setSummary(s);
      setLatest(r.length ? await api(`/api/eval/runs/${r[0].id}`) : null);
    } catch (e) {
      setFeedback({ tone: 'error', text: t('eval.loadError', { error: e.message }) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const runEvaluation = async () => {
    if (running) return;
    setRunning(true);
    setFeedback(null);
    try {
      const res = await api('/api/eval/runs', { method: 'POST', body: {} });
      setFeedback({ tone: 'success', text: t('eval.runDone', { id: res.run_id, n: res.summary.n }) });
      await load();
    } catch (e) {
      setFeedback({ tone: 'error', text: t('eval.runError', { error: e.message }) });
    } finally {
      setRunning(false);
    }
  };

  const importCsv = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await api('/api/eval/questions/import', { method: 'POST', form: fd });
      setFeedback({ tone: 'success', text: t('eval.imported', { n: res.imported, file: file.name }) });
      await load();
    } catch (e) {
      setFeedback({ tone: 'error', text: t('eval.importError', { error: e.message }) });
    } finally {
      if (csvRef.current) csvRef.current.value = '';
    }
  };

  const latestSummary = latest?.summary || runs[0]?.summary || {};

  /* Oldest to newest, last six runs. */
  const recentRuns = [...runs].reverse().slice(-6);
  const trendSeries = [
    { name: t('eval.m.refusal'), color: 'var(--viz-1)', values: recentRuns.map(r => pct(r.summary?.refusal_accuracy)) },
    { name: t('eval.m.citation'), color: 'var(--viz-2)', values: recentRuns.map(r => pct(r.summary?.citation_accuracy)) },
    { name: t('eval.m.answer'), color: 'var(--viz-3)', values: recentRuns.map(r => pct(r.summary?.answer_accuracy)) },
  ].filter(s => s.values.some(v => v !== null));
  const trendMin = Math.max(0, Math.floor(Math.min(
    60, ...trendSeries.flatMap(s => s.values.filter(v => v !== null)),
  ) / 10) * 10);

  const resultsById = useMemo(() => {
    const map = {};
    (latest?.results || []).forEach(r => { map[r.question_id] = r; });
    return map;
  }, [latest]);

  const categories = ['Semua', ...Array.from(new Set(questions.map(x => x.category).filter(Boolean)))];
  const visible = questions.filter(item =>
    (!q || item.question.toLowerCase().includes(q.toLowerCase()))
    && (category === 'Semua' || item.category === category));

  const needsReview = questions.filter(item => verdict(resultsById[item.id], item).ok === false).length;

  return (
    <div className="admin-page-container">
      {/* Header Utama Halaman */}
      <div className="admin-page-header-row evaluasi-header-row">
        <div className="admin-page-header">
          <h2>{t('eval.title')}</h2>
          <p className="subtitle is-live">
            {latest
              ? t('eval.subtitle', { id: latest.id, n: latestSummary.n, when: formatWhen(runs[0]?.created_at) })
              : t('eval.subtitleEmpty')}
          </p>
        </div>
        <div className="admin-header-actions evaluasi-header-actions">
          <input ref={csvRef} type="file" accept=".csv,text/csv" hidden onChange={e => importCsv(e.target.files[0])} />
          <button type="button" className="eval-btn-secondary" onClick={() => csvRef.current?.click()} title="Unggah berkas pertanyaan pengujian">
            <Upload size={14} /> {t('eval.importCsv')}
          </button>
          <button type="button" className="admin-btn-primary eval-run-btn" onClick={runEvaluation} disabled={running || questions.length === 0}>
            {running ? <RefreshCw size={14} className="spin-icon" /> : <Play size={14} fill="currentColor" />}
            {running ? t('eval.running') : t('eval.run')}
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`admin-banner ${feedback.tone}`} role="status">
          {feedback.tone === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label={t('eval.closeMsg')}><X size={16} /></button>
        </div>
      )}

      {/* Top 4 KPI Metrics Grid */}
      <div className="evaluasi-metrics-grid">
        {METRICS.map(m => {
          const value = latestSummary[m.key];
          const mt = tone(value, m.target);

          return (
            <div className={`evaluasi-metric-card status-${mt}`} key={m.key}>
              <div className="evaluasi-card-top-row">
                <h3 className="evaluasi-metric-title">{t(m.title)}</h3>
                <div className="metric-target">
                  <Target size={13} style={{ marginRight: '4px' }} /> {t('eval.target', { n: Math.round(m.target * 100) })}
                </div>
              </div>

              <div className={`metric-value ${mt}`}>
                {value === null || value === undefined ? '-' : `${pct(value)}%`}
              </div>

              {(value === null || value === undefined) && (
                <span className="metric-missing">{loading ? t('common.loading') : t(m.missing)}</span>
              )}
            </div>
          );
        })}
      </div>

      {/* Tengah: 2 Kolom (Tren Kualitas & Telemetri Realtime) */}
      <div className="evaluasi-two-col">
        {/* Kolom Kiri: Tren Kualitas */}
        <div className="admin-dashboard-card evaluasi-trend-card">
          <div className="card-header evaluasi-card-header">
            <div>
              <h3>{t('eval.trend.title')}</h3>
              <p className="card-subtitle">{t('eval.trend.count', { n: recentRuns.length })}</p>
            </div>
            {recentRuns.length >= 2 && (
              <div className="trend-legend-pills">
                <span className="legend-pill" style={{ '--color': 'var(--viz-1)' }}>
                  <span className="legend-dot"></span> Penolakan
                </span>
                <span className="legend-pill" style={{ '--color': 'var(--viz-2)' }}>
                  <span className="legend-dot"></span> Sitasi
                </span>
                <span className="legend-pill" style={{ '--color': 'var(--viz-3)' }}>
                  <span className="legend-dot"></span> Jawaban
                </span>
              </div>
            )}
          </div>
          <div className="card-body">
            {recentRuns.length < 2 || trendSeries.length === 0 ? (
              <div className="admin-empty-state eval-empty-trend">
                <BarChart4 size={28} color="var(--text-muted)" />
                <p>{t('eval.trend.empty')}</p>
              </div>
            ) : (
              <TrendLine
                series={trendSeries}
                labels={recentRuns.map(r => `#${r.id}`)}
                target={85}
                targetLabel={t('eval.trend.targetLabel', { n: 85 })}
                min={trendMin}
                max={100}
                unit="%"
                height={268}
                caption={t('eval.trend.caption')}
              />
            )}
          </div>
        </div>

        {/* Kolom Kanan: Penggunaan Nyata */}
        <div className="admin-dashboard-card evaluasi-telemetry-card">
          <div className="card-header evaluasi-card-header">
            <div>
              <h3>
                <BarChart4 size={18} style={{ marginRight: '8px', verticalAlign: 'text-bottom' }} />
                {t('eval.usage.title')}
              </h3>
              <p className="card-subtitle">{t('eval.usage.subtitle', { n: summary?.period_days || 30 })}</p>
            </div>
          </div>
          <div className="card-body">
            <div className="perf-grid">
              <div className="perf-item">
                <span className="perf-label">{t('eval.usage.p95')}</span>
                <strong className="perf-val tabular">
                  {summary?.latency_p95_ms ? t('eval.usage.seconds', { n: (summary.latency_p95_ms / 1000).toFixed(1) }) : '-'}
                </strong>
              </div>
              <div className="perf-item">
                <span className="perf-label">{t('eval.usage.under5')}</span>
                <strong className="perf-val tabular">
                  {summary?.under_5s_rate === null || summary?.under_5s_rate === undefined ? '-' : `${pct(summary.under_5s_rate)}%`}
                </strong>
              </div>
              <div className="perf-item">
                <span className="perf-label">{t('eval.usage.refusalRate')}</span>
                <strong className="perf-val tabular">{summary ? `${pct(summary.refusal_rate)}%` : '0%'}</strong>
              </div>
              <div className="perf-item">
                <span className="perf-label">{t('eval.usage.feedback')}</span>
                <strong className="perf-val tabular">
                  {summary ? `${summary.feedback_up} / ${summary.feedback_down}` : '0 / 0'}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bagian Bawah: Set Pertanyaan Evaluasi */}
      <div className="evaluasi-table-section">
        <div className="admin-page-header-row evaluasi-table-header-row">
          <div className="admin-page-header">
            <h3>{t('eval.set.title')}</h3>
            <p className="subtitle">
              {t('eval.set.count', { n: questions.length })}{needsReview > 0 && ` · ${t('eval.set.review', { n: needsReview })}`}
            </p>
          </div>
          <div className="admin-header-actions evaluasi-table-actions">
            <div className="admin-search-input evaluasi-search-input">
              <Search size={16} color="var(--text-muted)" aria-hidden="true" />
              <label htmlFor="eval-search" className="sr-only">{t('eval.searchLabel')}</label>
              <input id="eval-search" type="text" placeholder={t('eval.searchPlaceholder')} value={q} onChange={e => setQ(e.target.value)} />
            </div>
            <div className="admin-filter-dropdown evaluasi-filter-dropdown">
              <Filter size={15} aria-hidden="true" />
              <label htmlFor="eval-category" className="sr-only">{t('eval.filterLabel')}</label>
              <select id="eval-category" value={category} onChange={e => setCategory(e.target.value)}>
                {categories.map(c => <option key={c} value={c}>{c === 'Semua' ? t('eval.allCategories') : c}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="admin-table-container evaluasi-table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: '80px' }}>ID</th>
                <th>{t('eval.th.question')}</th>
                <th style={{ width: '180px' }}>{t('eval.th.category')}</th>
                <th style={{ width: '150px' }}>{t('eval.th.expected')}</th>
                <th style={{ width: '160px' }}>{t('eval.th.latest')}</th>
                <th style={{ width: '110px', textAlign: 'center' }}>{t('adash.th.action')}</th>
              </tr>
            </thead>
            <tbody>
              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="admin-empty-state">
                      <ClipboardList size={32} color="var(--text-muted)" />
                      <h4>{questions.length === 0 ? t('eval.empty.title') : t('eval.empty.noMatch')}</h4>
                      <p>
                        {questions.length === 0
                          ? t('eval.empty.text')
                          : t('eval.empty.noMatchText')}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
              {visible.map(item => {
                const result = resultsById[item.id];
                const v = verdict(result, item);
                const isOpen = openRow === item.id;
                return (
                  <React.Fragment key={item.id}>
                    <tr className={isOpen ? 'is-row-expanded' : ''}>
                      <td>
                        <span className="eval-id-pill">Q-{String(item.id).padStart(2, '0')}</span>
                      </td>
                      <td>
                        <span className="eval-question-text">{item.question}</span>
                      </td>
                      <td>
                        <span className="eval-category-tag">{item.category || 'Akademik'}</span>
                      </td>
                      <td>
                        <span className={`eval-expected-badge ${item.should_refuse ? 'is-refuse' : 'is-answer'}`}>
                          {item.should_refuse ? 'Tolak (Guardrail)' : 'Harus Dijawab'}
                        </span>
                      </td>
                      <td>
                        <span className={`admin-status-badge ${v.tone} eval-status-badge`}>
                          {v.tone === 'success' && <CheckCircle2 size={12} />}
                          {v.tone === 'warning' && <AlertTriangle size={12} />}
                          {v.tone === 'danger' && <XCircle size={12} />}
                          {v.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className={`eval-toggle-btn ${isOpen ? 'active' : ''}`}
                          disabled={!result}
                          aria-expanded={isOpen}
                          onClick={() => setOpenRow(isOpen ? null : item.id)}
                          title={result ? 'Lihat rincian respons dan sitasi' : 'Belum ada hasil pengujian'}
                        >
                          <span>{t('eval.detail')}</span>
                          <ChevronDown size={14} className={`chevron-icon ${isOpen ? 'rotate' : ''}`} />
                        </button>
                      </td>
                    </tr>
                    {isOpen && result && (
                      <tr className="eval-detail-row">
                        <td colSpan={6}>
                          <div className="eval-audit-breakdown">
                            {/* Card 1: Jawaban AI Pandu */}
                            <div className="eval-audit-card">
                              <div className="eval-audit-card-header">
                                <div className="audit-header-title">
                                  <Quote size={14} color="var(--primary)" />
                                  <span>{t('eval.d.system')}</span>
                                </div>
                                <span className="audit-latency-pill tabular">{result.latency_ms} ms</span>
                              </div>
                              <p className="eval-audit-text">{result.answer}</p>
                            </div>

                            {/* Card 2: Jawaban Rujukan (Ground Truth) */}
                            {item.expected_answer && (
                              <div className="eval-audit-card">
                                <div className="eval-audit-card-header">
                                  <div className="audit-header-title">
                                    <Target size={14} color="var(--accent)" />
                                    <span>{t('eval.d.reference')}</span>
                                  </div>
                                </div>
                                <p className="eval-audit-text reference">{item.expected_answer}</p>
                              </div>
                            )}

                            {/* Card 3: Sitasi Dokumen & Pasal */}
                            <div className="eval-audit-card full-width">
                              <div className="eval-audit-card-header">
                                <div className="audit-header-title">
                                  <BookOpen size={14} color="var(--success)" />
                                  <span>{t('eval.d.sources')}</span>
                                </div>
                                <span className="eval-cite-status">
                                  {result.citation_correct === true && <span className="cite-badge success"><Check size={12} /> Sitasi Sesuai</span>}
                                  {result.citation_correct === false && <span className="cite-badge warning"><AlertTriangle size={12} /> Sitasi Meleset</span>}
                                </span>
                              </div>
                              <div className="eval-citations-list">
                                {result.citations?.length ? (
                                  result.citations.map((c, idx) => (
                                    <div key={idx} className="eval-citation-chip">
                                      <FileText size={13} color="var(--primary)" />
                                      <strong>{c.document_name}</strong>
                                      {c.section && <span className="cite-section">· {c.section}</span>}
                                      <span className="cite-page">Hal. {c.page}</span>
                                    </div>
                                  ))
                                ) : (
                                  <p className="eval-no-citations">{item.should_refuse ? 'Tidak memerlukan sitasi (permintaan ditolak secara aman oleh Guardrail).' : t('eval.d.none')}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Evaluasi;
