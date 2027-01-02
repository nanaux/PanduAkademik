import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LifeBuoy, Mail, MessageCircle, CheckCircle2, Clock, Inbox } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import { api, auth } from '../api/client';
import { formatWhen } from '../utils/time';
import { openExternal } from '../native';
import './help.css';
import { useI18n } from '../i18n';

/* Pusat Bantuan: panduan singkat + "Hubungi admin" (laporan kendala yang benar-benar terkirim ke Admin -> Laporan).
   Dari chat, tombol "Laporkan jawaban ini" membuka halaman ini dengan kategori & pertanyaan terisi:
   /help?cat=jawaban&q=<pertanyaan>&log=<id>. Balasan admin tampil di "Laporan saya" dan di lonceng. */
const CATS = ['error', 'jawaban', 'info', 'akun', 'lainnya'];

const Help = () => {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const loggedIn = auth.isLoggedIn;
  const [cat, setCat] = useState(CATS.includes(params.get('cat')) ? params.get('cat') : 'error');
  const [msg, setMsg] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState('idle');          // idle | sending | sent | error
  const [err, setErr] = useState('');
  const [mine, setMine] = useState([]);
  const [direct, setDirect] = useState({});
  const question = params.get('q') || '';
  const logId = Number(params.get('log')) || null;

  const loadMine = () => { if (loggedIn) api('/api/support/mine').then(setMine).catch(() => {}); };
  useEffect(() => {
    loadMine();
    api('/api/support/contact').then(setDirect).catch(() => {});
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (location.hash === '#laporan') document.getElementById('laporan')?.scrollIntoView(); }, [mine.length]);

  const send = async (e) => {
    e.preventDefault();
    if (msg.trim().length < 10) { setErr(t('support.tooShort')); setState('error'); return; }
    if (!loggedIn && !contact.trim()) { setErr(t('support.needContact')); setState('error'); return; }
    setState('sending'); setErr('');
    try {
      await api('/api/support', { method: 'POST', body: {
        category: cat, message: msg.trim(), contact: contact.trim() || null,
        context: { page: params.get('from') || (question ? '/assistant' : '/help'), ...(question ? { question } : {}),
                   ...(logId ? { log_id: logId } : {}) },
      } });
      setState('sent'); setMsg(''); loadMine();
    } catch (ex) {
      setErr(ex.message); setState('error');
    }
  };

  const wa = direct.whatsapp ? `https://wa.me/${String(direct.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(t('support.waText'))}` : null;

  return (
    <div className="help-page">
      <TopHeader title={t('help.title')} />

      <div className="help-content">
        <div className="help-header-text">
          <h2 className="help-page-title">{t('help.heading')}</h2>
          <p className="help-page-subtitle">{t('help.subtitle')}</p>
        </div>

        <div className="help-grid">
          <div className="help-main-column">
            <Card className="help-guide-card">
              <h3 className="help-section-title">{t('help.guide')}</h3>
              {[1, 2, 3].map(n => (
                <div className="guide-step" key={n}>
                  <div className="step-circle">{n}</div>
                  <div className="step-text">
                    <h4>{t(`help.step${n}.title`)}</h4>
                    <p>{t(`help.step${n}.text`)}</p>
                  </div>
                </div>
              ))}
            </Card>

            <div className="help-support-block" id="hubungi">
              <h3 className="help-section-title">{t('help.contact')}</h3>
              <p className="support-desc">{t('support.desc')}</p>

              {state === 'sent' ? (
                <div className="support-sent" role="status">
                  <CheckCircle2 size={22} aria-hidden="true" />
                  <div>
                    <strong>{t('support.sentTitle')}</strong>
                    <p>{loggedIn ? t('support.sentText') : t('support.sentTextGuest')}</p>
                    <button type="button" className="support-link" onClick={() => setState('idle')}>{t('support.another')}</button>
                  </div>
                </div>
              ) : (
                <form className="support-form" onSubmit={send} noValidate>
                  {question && (
                    <div className="support-context">
                      <span>{t('support.aboutQuestion')}</span>
                      <q>{question}</q>
                    </div>
                  )}
                  <div className="form-group-help">
                    <label htmlFor="issue">{t('help.category')}</label>
                    <select id="issue" className="help-input" value={cat} onChange={e => setCat(e.target.value)}>
                      {CATS.map(c => <option key={c} value={c}>{t(`support.cat.${c}`)}</option>)}
                    </select>
                  </div>
                  <div className="form-group-help">
                    <label htmlFor="desc">{t('help.describe')}</label>
                    <textarea id="desc" rows={5} className="help-input" value={msg} maxLength={4000}
                              onChange={e => setMsg(e.target.value)} placeholder={t('support.placeholder')} />
                    <small className="support-count tabular">{msg.length}/4000</small>
                  </div>
                  {!loggedIn && (
                    <div className="form-group-help">
                      <label htmlFor="contact">{t('support.contact')}</label>
                      <input id="contact" className="help-input" value={contact} maxLength={200}
                             onChange={e => setContact(e.target.value)} placeholder="nama@email.com / 0812..." />
                    </div>
                  )}
                  {state === 'error' && <p className="support-error" role="alert">{err}</p>}
                  <Button size="md" type="submit" className="submit-ticket-btn" disabled={state === 'sending'}>
                    {state === 'sending' ? t('support.sending') : t('help.send')}
                  </Button>
                </form>
              )}
            </div>

            {loggedIn && (
              <div className="help-support-block" id="laporan">
                <h3 className="help-section-title">{t('support.mine')}</h3>
                {mine.length === 0 ? (
                  <p className="support-desc"><Inbox size={16} aria-hidden="true" /> {t('support.mineEmpty')}</p>
                ) : (
                  <ul className="support-list">
                    {mine.map(tk => (
                      <li key={tk.id} className={`support-item is-${tk.status}`}>
                        <div className="support-item-head">
                          <span className={`support-status is-${tk.status}`}>{t(`support.status.${tk.status}`)}</span>
                          <span className="support-cat">{t(`support.cat.${tk.category}`)}</span>
                          <time className="support-when">{formatWhen(tk.created_at)}</time>
                        </div>
                        <p className="support-msg">{tk.message}</p>
                        {tk.reply ? (
                          <div className="support-reply">
                            <strong>{t('support.adminReply')}</strong>
                            <p>{tk.reply}</p>
                          </div>
                        ) : (
                          <p className="support-wait"><Clock size={14} aria-hidden="true" /> {t('support.waiting')}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="help-side-column">
            <Card className="contact-card">
              <div className="contact-icon-wrapper"><LifeBuoy size={24} /></div>
              <h3>{t('help.office')}</h3>
              <p>{direct.office || t('help.hours')}</p>
              {(direct.email || wa) && (
                <div className="contact-actions">
                  {wa && (
                    <button type="button" className="contact-btn is-wa" onClick={() => openExternal(wa)}>
                      <MessageCircle size={16} aria-hidden="true" /> WhatsApp
                    </button>
                  )}
                  {direct.email && (
                    <a className="contact-btn" href={`mailto:${direct.email}?subject=${encodeURIComponent(t('support.mailSubject'))}`}>
                      <Mail size={16} aria-hidden="true" /> {direct.email}
                    </a>
                  )}
                </div>
              )}
              <p className="contact-note">{t('support.sideNote')}</p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Help;
