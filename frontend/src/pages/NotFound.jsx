import React from 'react';
import { Link } from 'react-router-dom';
import PandaMascot from '../components/mascot/PandaMascot';
import { useI18n } from '../i18n';
import './not-found.css';

/* Halaman 404: alamat salah ketik atau tautan lama tidak lagi berujung halaman kosong. */
export default function NotFound() {
  const { t } = useI18n();
  return (
    <main className="nf-page">
      <PandaMascot mood="welcome" size={140} />
      <p className="nf-code" aria-hidden="true">404</p>
      <h1>{t('notfound.title')}</h1>
      <p className="nf-desc">{t('notfound.desc')}</p>
      <div className="nf-actions">
        <Link to="/" className="nf-btn primary">{t('notfound.home')}</Link>
        <Link to="/assistant" className="nf-btn">{t('notfound.chat')}</Link>
        <Link to="/info" className="nf-btn">{t('notfound.info')}</Link>
      </div>
    </main>
  );
}
