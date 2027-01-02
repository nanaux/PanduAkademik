import React, { useEffect, useState } from 'react';
import { User, Shield, AppWindow, Save, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api, auth } from '../../api/client';
import { formatBytes, UPLOAD_LIMITS } from '../../config/uploads';
import '../../components/layout/AdminTable.css';
import './Pengaturan.css';
import { useI18n } from '../../i18n';

const TABS = [
  { id: 'profil', label: 'apref.tab.profile', icon: User },
  { id: 'akun', label: 'apref.tab.security', icon: Shield },
  { id: 'sistem', label: 'apref.tab.system', icon: AppWindow },
];

const Notice = ({ notice }) => (notice ? (
  <div className={`admin-banner ${notice.tone}`} role="status">
    {notice.tone === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
    <span>{notice.text}</span>
  </div>
) : null);

const Pengaturan = () => {
  const { t, lang } = useI18n();
  const [activeTab, setActiveTab] = useState('profil');
  const [me, setMe] = useState(auth.user);
  const [name, setName] = useState(auth.user?.name || '');
  const [profileNotice, setProfileNotice] = useState(null);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwNotice, setPwNotice] = useState(null);
  const [system, setSystem] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('/api/auth/me').then(u => { setMe(u); setName(u.name); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab === 'sistem' && !system) {
      api('/api/dashboard/system').then(setSystem).catch(() => setSystem({ error: true }));
    }
  }, [activeTab, system]);

  const saveProfile = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setProfileNotice(null);
    try {
      const u = await api('/api/auth/me', { method: 'PATCH', body: { name: name.trim() } });
      setMe(u);
      auth.set(auth.token, u); /* keep the sidebar and header in step */
      setProfileNotice({ tone: 'success', text: t('apref.profileSaved') });
    } catch (err) {
      setProfileNotice({ tone: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (pw.next.length < 8) { setPwNotice({ tone: 'error', text: t('apref.pwMin') }); return; }
    if (pw.next !== pw.confirm) { setPwNotice({ tone: 'error', text: t('apref.pwMismatch') }); return; }
    setSaving(true);
    setPwNotice(null);
    try {
      await api('/api/auth/password', { method: 'POST', body: { current_password: pw.current, new_password: pw.next } });
      setPw({ current: '', next: '', confirm: '' });
      setPwNotice({ tone: 'success', text: t('apref.pwChanged') });
    } catch (err) {
      setPwNotice({ tone: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const setPwField = k => e => setPw({ ...pw, [k]: e.target.value });
  const initials = (me?.name || 'Admin').split(' ').slice(0, 2).map(p => p[0]).join('').toUpperCase();

  const rows = system && !system.error ? [
    [t('apref.sys.llm'), system.llm_provider === 'fake' ? t('apref.sys.llmFake') : `${system.llm_provider} · ${system.llm_model}`],
    [t('apref.sys.embedding'), system.embedding_provider === 'fake' ? t('apref.sys.embeddingFake') : `${system.embedding_provider} · ${system.embedding_model}`],
    [t('apref.sys.database'), system.database],
    [t('apref.sys.topk'), system.top_k],
    [t('apref.sys.similarity'), system.similarity_threshold],
    [t('apref.sys.grounding'), system.grounding_threshold],
    [t('apref.sys.chunk'), t('apref.sys.chunkValue', { size: system.chunk_size, overlap: system.chunk_overlap })],
    [t('apref.sys.rate'), t('apref.sys.rateValue', { n: system.chat_rate_per_minute })
      + (system.daily_question_limit ? ` · ${t('apref.sys.dailyValue', { n: system.daily_question_limit })}` : '')],
    [t('apref.sys.uploadDoc'), formatBytes(UPLOAD_LIMITS.document.maxBytes)],
    [t('apref.sys.uploadZip'), t('apref.sys.uploadZipValue', { size: formatBytes(UPLOAD_LIMITS.archive.maxBytes), n: UPLOAD_LIMITS.archive.maxEntries })],
  ] : [];

  return (
    <div className="admin-page-container">
      <div className="pg-hero">
        <div className="admin-page-header">
          <h2>{t('anav.title.settings')}</h2>
          <p className="subtitle">{({ id: 'Atur profil, keamanan akun, dan konfigurasi sistem Pandu.', en: 'Manage your profile, account security and Pandu system configuration.', zh: '管理个人资料、账户安全和 Pandu 系统配置。' })[lang] || ''}</p>
        </div>
      </div>
      <div className="settings-layout">
        <div className="settings-nav" role="tablist">
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`settings-nav-item ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={18} /> {t(tab.label)}
              </button>
            );
          })}
        </div>

        <div className="settings-content">
          {activeTab === 'profil' && (
            <form className="settings-content-card fadeIn" onSubmit={saveProfile}>
              <div className="settings-card-header">
                <h3>{t('apref.profile.title')}</h3>
                <p>{t('apref.profile.text')}</p>
              </div>
              <div className="settings-card-body">
                <Notice notice={profileNotice} />
                <div className="profile-avatar-upload">
                  <div className="avatar-preview">{initials}</div>
                </div>
                <div className="form-group">
                  <label htmlFor="set-name">{t('apref.profile.name')}</label>
                  <input id="set-name" type="text" className="form-input" value={name} onChange={e => setName(e.target.value)} minLength={2} required />
                </div>
                <div className="form-group">
                  <label htmlFor="set-email">{t('apref.profile.email')}</label>
                  <input id="set-email" type="email" className="form-input" value={me?.email || ''} readOnly />
                  <span className="settings-hint">{t('apref.profile.emailHint')}</span>
                </div>
              </div>
              <div className="settings-footer">
                <button type="submit" className="admin-btn-primary" disabled={saving || name.trim().length < 2}>
                  <Save size={16} /> {saving ? t('common.saving') : t('apref.saveChanges')}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'akun' && (
            <form className="settings-content-card fadeIn" onSubmit={savePassword}>
              <div className="settings-card-header">
                <h3>{t('apref.pw.title')}</h3>
                <p>{t('apref.pw.text')}</p>
              </div>
              <div className="settings-card-body">
                <Notice notice={pwNotice} />
                <div className="form-group">
                  <label htmlFor="pw-current">{t('apref.pw.current')}</label>
                  <input id="pw-current" type="password" className="form-input" autoComplete="current-password" value={pw.current} onChange={setPwField('current')} required />
                </div>
                <div className="form-group">
                  <label htmlFor="pw-new">{t('apref.pw.new')}</label>
                  <input id="pw-new" type="password" className="form-input" autoComplete="new-password" value={pw.next} onChange={setPwField('next')} minLength={8} required />
                  <span className="settings-hint">{t('apref.pw.minHint')}</span>
                </div>
                <div className="form-group">
                  <label htmlFor="pw-confirm">{t('apref.pw.confirm')}</label>
                  <input id="pw-confirm" type="password" className="form-input" autoComplete="new-password" value={pw.confirm} onChange={setPwField('confirm')} required />
                </div>
              </div>
              <div className="settings-footer">
                <button type="submit" className="admin-btn-primary" disabled={saving}>
                  <Shield size={16} /> {saving ? t('common.saving') : t('apref.pw.title')}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'sistem' && (
            <div className="settings-content-card fadeIn">
              <div className="settings-card-header">
                <h3>{t('apref.tab.system')}</h3>
                <p>{t('apref.sys.text')}</p>
              </div>
              <div className="settings-card-body">
                {!system && <p className="settings-hint">{t('apref.sys.loading')}</p>}
                {system?.error && <Notice notice={{ tone: 'error', text: t('apref.sys.error') }} />}
                {rows.length > 0 && (
                  <dl className="settings-config">
                    {rows.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd className="tabular">{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Pengaturan;
