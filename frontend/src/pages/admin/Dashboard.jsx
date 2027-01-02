import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle, Clock, AlertTriangle, MessageSquare,
  ShieldAlert, FileSearch, ArrowRight, Cpu, UserCheck, AlertCircle, RefreshCw,
  FilePlus, Megaphone, PartyPopper, CalendarClock,
} from 'lucide-react';
import './Dashboard.css';
import './dashboard-redesign.css';
import '../../components/layout/AdminTable.css';
import StatusBars from '../../components/charts/StatusBars';
import GrowthChart from '../../components/charts/GrowthChart';
import { api, auth, mapDocument } from '../../api/client';
import { canAccessAdminPath } from '../../components/layout/adminAccess';
import { formatWhen } from '../../utils/time';
import { useI18n, t as tr, tStatus } from '../../i18n';

const STATUS_TONE = {
  'Terverifikasi': 'success',
  'Selesai': 'success',
  'Menunggu Validasi': 'warning',
  'Kedaluwarsa': 'danger',
  'Gagal': 'danger',
  'Dicabut': 'neutral',
};

/* "Selesai"/"Gagal" come from the activity feed; the rest are document statuses. */
const statusLabel = (status) => (status === 'Selesai' || status === 'Gagal' ? tr(`adash.st.${status}`) : tStatus(status));

const StatusBadge = ({ status }) => (
  <span className={`admin-status-badge ${STATUS_TONE[status] || 'neutral'}`}>{statusLabel(status)}</span>
);

const DL = {
  id: {
    greet: ['Selamat pagi', 'Selamat siang', 'Selamat sore', 'Selamat malam'],
    allClear: 'Semua beres, tidak ada yang perlu ditinjau.',
    summary: (w, e) => (w || e ? `${w ? `${w} dokumen menunggu validasi` : ''}${w && e ? ' · ' : ''}${e ? `${e} akan kedaluwarsa dalam 30 hari` : ''}` : 'Semua beres, tidak ada yang perlu ditinjau.'),
    quick: { add: 'Tambah Dokumen', validate: 'Validasi', info: 'Info Kampus' },
    todo: 'Perlu Tindakan', todoSub: 'Hal yang menunggu keputusan Anda',
    todoAllClear: 'Semua beres', todoAllClearText: 'Tidak ada dokumen yang menunggu validasi atau hampir kedaluwarsa.',
    expiring: (n) => `${n} dokumen akan kedaluwarsa dalam 30 hari`, expiringHint: 'Periksa masa berlakunya di Registri',
    check: 'Periksa', view: 'Lihat',
    statusTitle: 'Status Registri', statusSub: 'Sebaran dokumen menurut status',
  },
  en: {
    greet: ['Good morning', 'Good afternoon', 'Good afternoon', 'Good evening'],
    allClear: 'All clear, nothing to review.',
    summary: (w, e) => (w || e ? `${w ? `${w} document${w > 1 ? 's' : ''} awaiting review` : ''}${w && e ? ' · ' : ''}${e ? `${e} expiring within 30 days` : ''}` : 'All clear, nothing to review.'),
    quick: { add: 'Add Document', validate: 'Review', info: 'Campus Info' },
    todo: 'Needs Attention', todoSub: 'Items waiting for your decision',
    todoAllClear: 'All clear', todoAllClearText: 'No documents are awaiting review or close to expiring.',
    expiring: (n) => `${n} document${n > 1 ? 's' : ''} expiring within 30 days`, expiringHint: 'Check validity in the Registry',
    check: 'Review', view: 'View',
    statusTitle: 'Registry Status', statusSub: 'Documents by status',
  },
  zh: {
    greet: ['早上好', '中午好', '下午好', '晚上好'],
    allClear: '一切就绪，没有需要审核的内容。',
    summary: (w, e) => (w || e ? `${w ? `${w} 份文件待审核` : ''}${w && e ? ' · ' : ''}${e ? `${e} 份将在 30 天内到期` : ''}` : '一切就绪，没有需要审核的内容。'),
    quick: { add: '添加文件', validate: '审核', info: '校园信息' },
    todo: '待处理', todoSub: '等待您决定的事项',
    todoAllClear: '一切就绪', todoAllClearText: '没有待审核或即将到期的文件。',
    expiring: (n) => `${n} 份文件将在 30 天内到期`, expiringHint: '在登记册中查看有效期',
    check: '审核', view: '查看',
    statusTitle: '登记册状态', statusSub: '按状态划分的文件',
  },
};

const greetIndex = (h = new Date().getHours()) => (h >= 4 && h < 11 ? 0 : h >= 11 && h < 15 ? 1 : h >= 15 && h < 18 ? 2 : 3);

const Dashboard = () => {
  const { t, lang } = useI18n();
  const L = DL[lang] || DL.id;
  const firstName = (auth.user?.name || '').trim().split(/\s+/)[0] || 'Admin';
  const [summary, setSummary] = useState(null);
  const [activity, setActivity] = useState([]);
  const [pending, setPending] = useState([]);
  const [allDocs, setAllDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    // Semua dokumen dipakai untuk sumbu waktu grafik pertumbuhan; gagal di sini tidak menggagalkan dashboard.
    api('/api/documents').then(rows => setAllDocs(Array.isArray(rows) ? rows : [])).catch(() => {});
    return Promise.all([
      api('/api/dashboard/summary'),
      api('/api/dashboard/activity?limit=6'),
      api(`/api/documents?status=${encodeURIComponent('Menunggu Validasi')}`),
    ])
      .then(([s, a, p]) => {
        setSummary(s);
        setActivity(a);
        setPending(p.map(mapDocument));
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const counts = summary?.documents || {};
  const verified = counts['Terverifikasi'] || 0;
  const waiting = counts['Menunggu Validasi'] || 0;
  const totalDocs = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const expiring = summary?.expiring_soon || 0;
  const questions = summary?.questions || 0;

  const stats = [
    {
      title: t('adash.stat.verified'),
      value: verified,
      unit: 'Berkas',
      badgeText: totalDocs ? `${Math.round((verified / totalDocs) * 100)}% Registri` : '0% Registri',
      badgeTone: 'neutral',
      icon: <CheckCircle size={17} />,
      to: '/admin/registri',
    },
    {
      title: t('adash.stat.waiting'),
      value: waiting,
      unit: 'Berkas',
      badgeText: waiting > 0 ? `${waiting} Perlu Ditinjau` : t('adash.stat.noQueue'),
      badgeTone: waiting > 0 ? 'warning' : 'neutral',
      icon: <Clock size={17} />,
      to: '/admin/validasi',
    },
    {
      title: t('adash.stat.expiring'),
      value: expiring,
      unit: 'Berkas',
      badgeText: expiring > 0 ? `${expiring} < 30 Hari` : 'Semua Aktif',
      badgeTone: expiring > 0 ? 'warning' : 'neutral',
      icon: <AlertTriangle size={17} />,
      to: '/admin/registri',
    },
    {
      title: t('adash.stat.questions', { n: summary?.period_days || 30 }),
      value: questions,
      unit: 'Kueri',
      badgeText: questions > 0 ? `Refusal ${Math.round((summary?.refusal_rate || 0) * 100)}%` : '30 Hari Terakhir',
      badgeTone: 'neutral',
      icon: <MessageSquare size={17} />,
      to: '/admin/evaluasi',
    },
  ];

  const expired = counts['Kedaluwarsa'] || 0;
  const revoked = (counts['Dicabut'] || 0) + (counts['Tidak Berlaku'] || 0);

  const quick = [
    { to: '/admin/registri', label: L.quick.add, icon: FilePlus },
    { to: '/admin/validasi', label: L.quick.validate, icon: ShieldAlert },
    { to: '/admin/info', label: L.quick.info, icon: Megaphone },
  ].filter((q) => canAccessAdminPath(q.to));
  const canValidate = canAccessAdminPath('/admin/validasi');
  const todoCount = pending.length + (expiring > 0 ? 1 : 0);

  return (
    <div className="admin-page-container dash-page">
      <div className="admin-page-header-row">
        <div className="admin-page-header">
          <h2>{L.greet[greetIndex()]}, {firstName}</h2>
          <p className="subtitle is-live">{loading && !summary ? t('common.loading') : L.summary(waiting, expiring)}</p>
        </div>
        <div className="admin-header-actions">
          <button type="button" className="admin-btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} /> {loading ? t('common.loading') : t('adash.reload')}
          </button>
        </div>
        {quick.length > 0 && (
          <div className="dash-quick" role="navigation" aria-label="Pintasan">
            {quick.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="dash-quick-btn">
                <span className="dash-quick-ic"><Icon size={16} aria-hidden="true" /></span>{label}
                <ArrowRight size={14} className="dash-quick-arrow" aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="admin-banner error" role="alert">
          <AlertCircle size={18} />
          <span>{t('adash.loadError', { error })}</span>
        </div>
      )}

      <div className="admin-stat-grid">
        {stats.map((stat) => (
          <Link className="admin-stat-card" key={stat.title} to={stat.to}>
            <div className="admin-stat-header">
              <div className="admin-stat-icon-wrap">{stat.icon}</div>
              <span className={`admin-stat-badge ${stat.badgeTone || 'neutral'}`}>
                {loading && !summary ? '···' : stat.badgeText}
              </span>
            </div>
            <div className="admin-stat-main">
              <div className="admin-stat-value">
                {loading && !summary ? '–' : stat.value}
                <span className="admin-stat-unit">{stat.unit}</span>
              </div>
              <div className="admin-stat-title">{stat.title}</div>
            </div>
          </Link>
        ))}
      </div>

      <div className="dash-grid">
        <div className="dash-col">
          <section className="admin-dashboard-card chart-card">
            <div className="card-header">
              <div>
                <h3>{t('adash.chart.title')}</h3>
                <p className="card-subtitle">{t('adash.chart.count', { n: totalDocs })}</p>
              </div>
              <Link to="/admin/registri" className="admin-link-pill">
                <span>Buka Registri</span>
                <ArrowRight size={13} className="pill-arrow" />
              </Link>
            </div>
            <div className="card-body">
              <GrowthChart docs={allDocs} height={230} />
            </div>
          </section>

          <section className="admin-dashboard-card">
            <div className="card-header">
              <div>
                <h3>{t('adash.activity.title')}</h3>
                <p className="card-subtitle">{t('adash.activity.subtitle')}</p>
              </div>
              <Link to="/admin/aktivitas" className="admin-link-pill">
                <span>{t('adash.activity.open')}</span>
                <ArrowRight size={13} className="pill-arrow" />
              </Link>
            </div>
            <div className="card-body no-padding">
              {activity.length === 0 ? (
                <div className="admin-empty-state">
                  <FileSearch size={28} color="var(--text-muted)" />
                  <p>{loading ? t('adash.activity.loading') : t('adash.activity.empty')}</p>
                </div>
              ) : (
                <ul className="admin-activity-list dash-timeline">
                  {activity.map((act, i) => (
                    <li key={`${act.kind}-${act.document_id}-${i}`} className="admin-activity-item">
                      <span className={`activity-avatar ${act.actor === 'admin' ? 'admin' : 'engine'}`}>
                        {act.actor === 'admin' ? <UserCheck size={14} /> : <Cpu size={14} />}
                      </span>
                      <div className="activity-details">
                        <h4>{act.text}</h4>
                        <p>
                          {act.actor === 'admin' ? t('common.admin') : act.actor === 'system' ? t('adash.actor.system') : t('adash.actor.engine')}
                          {' · '}{formatWhen(act.at)}
                        </p>
                      </div>
                      <div className="activity-status"><StatusBadge status={act.status} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        <aside className="dash-col">
          <section className="admin-dashboard-card dash-todo">
            <div className="card-header">
              <div>
                <h3>{L.todo} {todoCount > 0 && <span className="dash-count">{todoCount}</span>}</h3>
                <p className="card-subtitle">{L.todoSub}</p>
              </div>
            </div>
            <div className="card-body no-padding">
              {!loading && todoCount === 0 ? (
                <div className="dash-allclear">
                  <span className="dash-allclear-ic"><PartyPopper size={22} aria-hidden="true" /></span>
                  <strong>{L.todoAllClear}</strong>
                  <p>{L.todoAllClearText}</p>
                </div>
              ) : (
                <ul className="dash-todo-list">
                  {pending.slice(0, 5).map((doc) => (
                    <li key={doc.id} className="dash-todo-item">
                      <span className="dash-todo-ic is-warn"><Clock size={15} aria-hidden="true" /></span>
                      <div className="dash-todo-text">
                        <strong>{doc.name}</strong>
                        <span>{doc.version}{doc.updated ? ` · ${doc.updated}` : ''}{doc.ingestStatus === 'gagal' ? ` · ${t('adash.ingestFailed')}` : ''}</span>
                      </div>
                      {canValidate && (
                        <Link to="/admin/validasi" className="dash-todo-btn">{L.check}</Link>
                      )}
                    </li>
                  ))}
                  {expiring > 0 && (
                    <li className="dash-todo-item">
                      <span className="dash-todo-ic is-amber"><CalendarClock size={15} aria-hidden="true" /></span>
                      <div className="dash-todo-text">
                        <strong>{L.expiring(expiring)}</strong>
                        <span>{L.expiringHint}</span>
                      </div>
                      {canAccessAdminPath('/admin/registri') && <Link to="/admin/registri" className="dash-todo-btn">{L.view}</Link>}
                    </li>
                  )}
                </ul>
              )}
            </div>
          </section>

          <section className="admin-dashboard-card">
            <div className="card-header">
              <div>
                <h3>{L.statusTitle}</h3>
                <p className="card-subtitle">{L.statusSub}</p>
              </div>
            </div>
            <div className="card-body">
              <StatusBars
                total={verified + waiting + expired + revoked}
                caption={t('adash.chart.caption')}
                data={[
                  { key: 'verified', tone: 'verified', label: tStatus('Terverifikasi'), value: verified },
                  { key: 'waiting', tone: 'waiting', label: t('adash.chart.waiting'), value: waiting },
                  { key: 'expired', tone: 'expired', label: tStatus('Kedaluwarsa'), value: expired },
                  { key: 'revoked', tone: 'revoked', label: tStatus('Tidak Berlaku'), value: revoked },
                ]}
              />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};

export default Dashboard;
