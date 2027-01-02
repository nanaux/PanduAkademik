import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Trash2, MessageSquare, Check, User, FileText, AlertCircle, ExternalLink, UserX, Globe, SunMoon, Volume2 } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import { api, auth, privateFileUrl } from '../api/client';
import { formatBytes } from '../config/uploads';
import { formatWhen, parseServerDate } from '../utils/time';
import { deleteAllConversations, listConversations } from '../api/history';
import { useI18n } from '../i18n';
import LanguageSwitcher from '../components/i18n/LanguageSwitcher';
import ThemeSwitcher from '../components/theme/ThemeSwitcher';
import SplashSoundSetting from '../components/sound/SplashSoundSetting';
import './settings.css';

const hoursLeft = (expires) => {
  const d = parseServerDate(expires);
  if (!d) return null;
  return Math.max(0, Math.round((d.getTime() - Date.now()) / 3600000));
};

const Notice = ({ notice }) => (notice ? (
  <p className={`student-settings-notice ${notice.tone}`} role="status">
    {notice.tone === 'success' ? <Check size={14} /> : <AlertCircle size={14} />} {notice.text}
  </p>
) : null);

const Settings = () => {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [delPw, setDelPw] = useState('');
  const [delNotice, setDelNotice] = useState(null);
  const [history, setHistory] = useState([]);
  const [cleared, setCleared] = useState(false);

  const [me, setMe] = useState(auth.user);
  const [name, setName] = useState(auth.user?.name || '');
  const [profileNotice, setProfileNotice] = useState(null);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwNotice, setPwNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const [docs, setDocs] = useState([]);
  const [docsState, setDocsState] = useState('loading');

  const loadDocs = () => api('/api/my-documents')
    .then(rows => { setDocs(rows); setDocsState('ready'); })
    .catch(() => setDocsState('error'));

  useEffect(() => {
    api('/api/auth/me').then(u => { setMe(u); setName(u.name); }).catch(() => {});
    loadDocs();
    listConversations().then(setHistory).catch(() => {});
  }, []);

  const messageCount = history.reduce((n, c) => n + (c.message_count || 0), 0);

  const clearHistory = async () => {
    if (!window.confirm(t('settings.confirmClearHistory', { n: history.length }))) return;
    try {
      await deleteAllConversations();
      setHistory([]);
      setCleared(true);
    } catch (e) {
      window.alert(e.message);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    if (saving || name.trim().length < 2) return;
    setSaving(true);
    setProfileNotice(null);
    try {
      const u = await api('/api/auth/me', { method: 'PATCH', body: { name: name.trim() } });
      setMe(u);
      auth.set(auth.token, u);
      setProfileNotice({ tone: 'success', text: t('settings.nameSaved') });
    } catch (err) {
      setProfileNotice({ tone: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (pw.next.length < 8) { setPwNotice({ tone: 'error', text: t('settings.pwTooShort') }); return; }
    if (pw.next !== pw.confirm) { setPwNotice({ tone: 'error', text: t('settings.pwMismatch') }); return; }
    setSaving(true);
    setPwNotice(null);
    try {
      await api('/api/auth/password', { method: 'POST', body: { current_password: pw.current, new_password: pw.next } });
      setPw({ current: '', next: '', confirm: '' });
      setPwNotice({ tone: 'success', text: t('settings.pwChanged') });
    } catch (err) {
      setPwNotice({ tone: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const removeDoc = async (doc) => {
    if (!window.confirm(t('settings.confirmDeleteDoc', { name: doc.name }))) return;
    try {
      await api(`/api/my-documents/${doc.id}`, { method: 'DELETE' });
      loadDocs();
    } catch (e) {
      window.alert(e.message);
    }
  };

  const setPwField = k => e => setPw({ ...pw, [k]: e.target.value });

  /* Required by Google Play and the App Store for apps with accounts. */
  const deleteAccount = async (e) => {
    e.preventDefault();
    if (!delPw) { setDelNotice({ tone: 'error', text: t('settings.delNeedPw') }); return; }
    if (!window.confirm(t('settings.confirmDeleteAccount'))) return;
    try {
      await api('/api/auth/me', { method: 'DELETE', body: { password: delPw } });
      auth.clear();
      navigate('/', { replace: true });
    } catch (err) {
      setDelNotice({ tone: 'error', text: err.message });
    }
  };

  return (
    <div className="student-settings">
      <TopHeader title={t('settings.title')} />

      <div className="student-settings-body">
        <section className="student-settings-card">
          <header>
            <User size={20} />
            <div>
              <h2>{t('settings.account')}</h2>
              <p>{t('settings.accountDesc')}</p>
            </div>
          </header>
          <form className="student-settings-form" onSubmit={saveProfile}>
            <div className="student-settings-field">
              <label htmlFor="s-name">{t('settings.name')}</label>
              <input id="s-name" className="form-input" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="student-settings-field">
              <label htmlFor="s-email">{t('settings.email')}</label>
              <input id="s-email" className="form-input" value={me?.email || ''} readOnly />
            </div>
            <div className="student-settings-actions">
              <Notice notice={profileNotice} />
              <button type="submit" className="student-settings-primary" disabled={saving || name.trim().length < 2}>{t('settings.saveName')}</button>
            </div>
          </form>

          <form className="student-settings-form" onSubmit={savePassword}>
            <h3>{t('settings.changePw')}</h3>
            <div className="student-settings-grid">
              <div className="student-settings-field">
                <label htmlFor="s-pw">{t('settings.currentPw')}</label>
                <input id="s-pw" type="password" className="form-input" autoComplete="current-password" value={pw.current} onChange={setPwField('current')} />
              </div>
              <div className="student-settings-field">
                <label htmlFor="s-pw-new">{t('settings.newPw')}</label>
                <input id="s-pw-new" type="password" className="form-input" autoComplete="new-password" value={pw.next} onChange={setPwField('next')} />
              </div>
              <div className="student-settings-field">
                <label htmlFor="s-pw-confirm">{t('settings.confirmPw')}</label>
                <input id="s-pw-confirm" type="password" className="form-input" autoComplete="new-password" value={pw.confirm} onChange={setPwField('confirm')} />
              </div>
            </div>
            <div className="student-settings-actions">
              <Notice notice={pwNotice} />
              <button type="submit" className="student-settings-primary" disabled={saving || !pw.current || !pw.next}>{t('settings.changePw')}</button>
            </div>
          </form>
        </section>

        <section className="student-settings-card">
          <header>
            <Globe size={20} />
            <div>
              <h2>{t('settings.language')}</h2>
              <p>{t('settings.languageDesc')}</p>
            </div>
          </header>
          <div className="student-settings-lang">
            <LanguageSwitcher />
          </div>
        </section>

        <section className="student-settings-card">
          <header>
            <SunMoon size={20} />
            <div>
              <h2>{t('theme.label')}</h2>
              <p>{t('theme.hint')}</p>
            </div>
          </header>
          <ThemeSwitcher variant="segmented" />
        </section>

        <section className="student-settings-card">
          <header>
            <Volume2 size={20} />
            <div>
              <h2>{t('sound.label')}</h2>
              <p>{t('sound.hint')}</p>
            </div>
          </header>
          <SplashSoundSetting />
        </section>

        <section className="student-settings-card">
          <header>
            <FileText size={20} />
            <div>
              <h2>{t('settings.myDocs')}</h2>
              <p>{t('settings.myDocsDesc')}</p>
            </div>
          </header>
          {docsState === 'loading' && <p className="student-settings-muted">{t('common.loading')}</p>}
          {docsState === 'error' && <p className="student-settings-muted">{t('settings.docsError')}</p>}
          {docsState === 'ready' && docs.length === 0 && (
            <p className="student-settings-muted">{t('settings.docsEmpty')}</p>
          )}
          {docs.length > 0 && (
            <ul className="student-docs">
              {docs.map(d => {
                const left = hoursLeft(d.expires_at);
                return (
                  <li key={d.id}>
                    <FileText size={18} />
                    <div className="student-docs-text">
                      <strong>{d.name}</strong>
                      <span>
                        {formatBytes(d.size_bytes)}{d.pages ? ` · ${t('settings.docPages', { n: d.pages })}` : ''} · {t('settings.docUploaded', { when: formatWhen(d.created_at) })}
                        {left !== null && ` · ${left >= 24 ? t('settings.docExpiresDays', { n: Math.round(left / 24) }) : t('settings.docExpiresHours', { n: left })}`}
                      </span>
                      {d.ingest_status === 'gagal' && <span className="student-docs-error">{d.ingest_error}</span>}
                    </div>
                    <button type="button" className="student-docs-btn" onClick={() => window.open(privateFileUrl(d.id), '_blank', 'noopener')} title={d.file_type === 'docx' ? t('settings.downloadFile') : t('settings.openPdf')} aria-label={d.file_type === 'docx' ? t('settings.downloadFile') : t('settings.openPdf')}>
                      <ExternalLink size={15} />
                    </button>
                    <button type="button" className="student-docs-btn danger" onClick={() => removeDoc(d)} title={t('settings.deleteNow')} aria-label={t('settings.deleteNow')}>
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="student-settings-card">
          <header>
            <MessageSquare size={20} />
            <div>
              <h2>{t('settings.history')}</h2>
              <p>{t('settings.historyDesc')}</p>
            </div>
          </header>
          <dl className="student-settings-stats">
            <div><dt>{t('settings.conversations')}</dt><dd className="tabular">{history.length}</dd></div>
            <div><dt>{t('settings.messages')}</dt><dd className="tabular">{messageCount}</dd></div>
          </dl>
          <div className="student-settings-actions">
            {cleared && <span className="student-settings-done"><Check size={14} /> {t('settings.historyCleared')}</span>}
            <button type="button" className="student-settings-danger" onClick={clearHistory} disabled={history.length === 0}>
              <Trash2 size={16} /> {t('settings.clearHistory')}
            </button>
          </div>
        </section>

        <section className="student-settings-card is-danger">
          <header>
            <UserX size={20} />
            <div>
              <h2>{t('settings.deleteAccount')}</h2>
              <p>{t('settings.deleteAccountDesc')}</p>
            </div>
          </header>
          <form className="student-settings-form" onSubmit={deleteAccount}>
            <div className="student-settings-field">
              <label htmlFor="s-del-pw">{t('settings.delPwLabel')}</label>
              <input id="s-del-pw" type="password" className="form-input" autoComplete="current-password" value={delPw} onChange={e => setDelPw(e.target.value)} />
            </div>
            <div className="student-settings-actions">
              <Notice notice={delNotice} />
              <button type="submit" className="student-settings-danger"><UserX size={16} /> {t('settings.deleteMyAccount')}</button>
            </div>
          </form>
        </section>

        <section className="student-settings-card">
          <header>
            <ShieldCheck size={20} />
            <div>
              <h2>{t('settings.privacy')}</h2>
              <p>{t('settings.privacyIntro')}</p>
            </div>
          </header>
          <ul className="student-settings-list">
            <li><strong>{t('settings.privAccountLabel')}</strong> {t('settings.privAccount')}</li>
            <li><strong>{t('settings.privHistoryLabel')}</strong> {t('settings.privHistory')}</li>
            <li><strong>{t('settings.privEvalLabel')}</strong> {t('settings.privEvalA')} <em>{t('settings.privEvalEm')}</em> {t('settings.privEvalB')}</li>
            <li><strong>{t('settings.privDocsLabel')}</strong> {t('settings.privDocs')}</li>
          </ul>
        </section>
      </div>
    </div>
  );
};

export default Settings;
