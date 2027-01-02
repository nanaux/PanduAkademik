import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Inbox,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  MessageSquareReply,
  User as UserIcon,
  Mail,
  RefreshCw,
} from 'lucide-react';
import '../../components/layout/AdminTable.css';
import './laporan.css';
import { api } from '../../api/client';
import { formatWhen } from '../../utils/time';
import { useI18n } from '../../i18n';

/* Admin -> Laporan: kendala yang dikirim pengguna lewat Bantuan / "Laporkan jawaban ini".
   Admin membaca, membalas (balasan tampil di Bantuan & lonceng pengguna), dan menandai status. */
const STATUSES = ['baru', 'diproses', 'selesai'];

export default function Laporan() {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({});
  const [status, setStatus] = useState('baru');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    Promise.all([
      api(`/api/support${status === 'all' ? '' : `?status=${status}`}`),
      api('/api/support/stats'),
    ])
      .then(([r, s]) => {
        setRows(Array.isArray(r) ? r : []);
        setStats(s || {});
      })
      .catch((e) => setNotice({ tone: 'error', text: e.message }))
      .finally(() => setLoading(false));
  };

  useEffect(load, [status, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k
      ? rows.filter((r) =>
          `${r.message} ${r.user?.name || ''} ${r.user?.email || ''} ${r.contact || ''}`
            .toLowerCase()
            .includes(k)
        )
      : rows;
  }, [rows, q]);

  const pick = (r) => {
    setOpen(r);
    setReply(r.reply || '');
  };

  const save = async (next) => {
    if (!open) return;
    setBusy(true);
    try {
      const body = { reply };
      if (next) body.status = next;
      const r = await api(`/api/support/${open.id}`, { method: 'PATCH', body });
      setNotice({ tone: 'success', text: t('alap.saved') });
      setOpen(null);
      load();
      window.dispatchEvent(new Event('pandu_support_update'));
      return r;
    } catch (e) {
      setNotice({ tone: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const totalAll = (stats.baru || 0) + (stats.diproses || 0) + (stats.selesai || 0);

  return (
    <div className="admin-page-container laporan-page-container">
      {/* Header Halaman */}
      <div className="admin-page-header-row laporan-header-row">
        <div className="admin-page-header">
          <h2>{t('alap.title')}</h2>
          <p className="subtitle">{t('alap.subtitle')}</p>
        </div>
        <div className="admin-header-actions laporan-header-actions">
          <button type="button" className="admin-btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            {loading ? t('common.loading') : 'Segarkan Data'}
          </button>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="laporan-toolbar">
        <div className="lap-tabs" role="tablist" aria-label={t('alap.statusAria')}>
          {[...STATUSES, 'all'].map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={status === s}
              className={`lap-tab${status === s ? ' is-on' : ''}`}
              onClick={() => setStatus(s)}
            >
              {s === 'all' ? t('common.all') : t(`support.status.${s}`)}
              <span className="lap-tab-n tabular">
                {s === 'all' ? totalAll : stats[s] ?? 0}
              </span>
            </button>
          ))}
        </div>

        <div className="laporan-search-input-wrap">
          <Search size={15} color="var(--text-muted)" aria-hidden="true" />
          <label htmlFor="lap-search" className="sr-only">
            {t('alap.search')}
          </label>
          <input
            id="lap-search"
            type="text"
            placeholder={t('alap.search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      {notice && (
        <div className={`admin-banner ${notice.tone}`} role="status">
          {notice.tone === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label={t('eval.closeMsg')}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Konten Utama: Panel Bersih saat 0 Laporan / List Laporan saat Ada Data */}
      {!loading && visible.length === 0 ? (
        <div className="laporan-empty-panel">
          <div className="laporan-empty-icon-wrap">
            <Inbox size={26} />
          </div>
          <h3 className="laporan-empty-title">Tidak Ada Laporan Tertunda</h3>
          <p className="laporan-empty-desc">
            Kotak masuk saat ini bersih. Belum ada kendala akademik, pertanyaan bantuan, atau koreksi jawaban AI yang dikirimkan oleh mahasiswa.
          </p>

          {/* Alur Kerja Penanganan Tiket (Informatif & Profesional) */}
          <div className="laporan-workflow-grid">
            <div className="laporan-workflow-step">
              <div className="laporan-step-header">
                <span className="laporan-step-num">1</span>
                <span>Pengajuan Mahasiswa</span>
              </div>
              <p className="laporan-step-text">
                Mahasiswa mengajukan pertanyaan atau mengoreksi jawaban AI melalui menu Bantuan di aplikasi Pandu.
              </p>
            </div>

            <div className="laporan-workflow-step">
              <div className="laporan-step-header">
                <span className="laporan-step-num">2</span>
                <span>Peninjauan Admin</span>
              </div>
              <p className="laporan-step-text">
                Admin memverifikasi kendala dokumen/sistem, menyusun solusi resmi, dan memperbarui status tiket.
              </p>
            </div>

            <div className="laporan-workflow-step">
              <div className="laporan-step-header">
                <span className="laporan-step-num">3</span>
                <span>Notifikasi Real-time</span>
              </div>
              <p className="laporan-step-text">
                Tanggapan admin langsung terkirim ke lonceng notifikasi dan menu Bantuan mahasiswa secara instan.
              </p>
            </div>
          </div>

          <button type="button" className="laporan-refresh-btn" onClick={load}>
            <RefreshCw size={13.5} /> Periksa Ulang Kotak Masuk
          </button>
        </div>
      ) : (
        <ul className="lap-list">
          {visible.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className={`lap-row${open?.id === r.id ? ' is-open' : ''}`}
                onClick={() => pick(r)}
              >
                <span className={`support-status is-${r.status}`}>
                  {t(`support.status.${r.status}`)}
                </span>
                <span className="lap-cat">{t(`support.cat.${r.category}`)}</span>
                <span className="lap-msg">{r.message}</span>
                <span className="lap-who">{r.user?.name || r.contact || t('alap.guest')}</span>
                <time className="lap-when">{formatWhen(r.created_at)}</time>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Slide-out Drawer Detail & Balas Laporan */}
      {open && (
        <div
          className="lap-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={t('alap.detail')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(null);
          }}
        >
          <div className="lap-drawer-panel">
            <div className="lap-drawer-head">
              <h3>
                {t('alap.detail')} #{open.id}
              </h3>
              <button type="button" onClick={() => setOpen(null)} aria-label={t('eval.closeMsg')}>
                <X size={18} />
              </button>
            </div>
            <dl className="lap-meta">
              <div>
                <dt>{t('alap.from')}</dt>
                <dd>
                  {open.user ? (
                    <>
                      <UserIcon size={14} aria-hidden="true" /> {open.user.name} ({open.user.email})
                    </>
                  ) : (
                    <>
                      <Mail size={14} aria-hidden="true" /> {open.contact}
                    </>
                  )}
                </dd>
              </div>
              <div>
                <dt>{t('alap.category')}</dt>
                <dd>{t(`support.cat.${open.category}`)}</dd>
              </div>
              <div>
                <dt>{t('alap.sent')}</dt>
                <dd>{formatWhen(open.created_at)}</dd>
              </div>
              {open.context?.page && (
                <div>
                  <dt>{t('alap.page')}</dt>
                  <dd>
                    <code>{open.context.page}</code>
                  </dd>
                </div>
              )}
            </dl>
            <p className="lap-full">{open.message}</p>
            {open.context?.question && (
              <div className="support-context">
                <span>{t('support.aboutQuestion')}</span>
                <q>{open.context.question}</q>
                <Link to="/admin/evaluasi" className="lap-link">
                  {t('alap.toEval')}
                </Link>
              </div>
            )}
            <label htmlFor="lap-reply" className="lap-label">
              <MessageSquareReply size={16} aria-hidden="true" /> {t('alap.reply')}
            </label>
            <textarea
              id="lap-reply"
              className="form-input"
              rows={5}
              maxLength={4000}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={t('alap.replyPh')}
            />
            <div className="lap-actions">
              <button
                type="button"
                className="admin-btn-ghost"
                disabled={busy}
                onClick={() => save('diproses')}
              >
                {t('alap.saveProcess')}
              </button>
              <button
                type="button"
                className="admin-btn-primary"
                disabled={busy}
                onClick={() => save('selesai')}
              >
                {t('alap.saveDone')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
