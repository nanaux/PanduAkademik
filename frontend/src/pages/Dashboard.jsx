import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { MessageSquare, ArrowRight } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import DocumentCard from '../components/document/DocumentCard';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import EventCard from '../components/events/EventCard';
import { api, mapDocument } from '../api/client';
import { listConversations } from '../api/history';
import { welcomeText } from '../utils/greeting';
import { useI18n } from '../i18n';
import './dashboard.css';

const Dashboard = () => {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [documents, setDocuments] = useState([]);
  const [docsState, setDocsState] = useState('loading');
  const navigate = useNavigate();

  /* Same public list the Documents page uses, so every card opens a document
     the detail page can actually find. */
  useEffect(() => {
    api('/api/documents/public')
      .then(rows => { setDocuments(rows.map(mapDocument)); setDocsState('ready'); })
      .catch(() => setDocsState('error'));
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/assistant?q=${encodeURIComponent(query)}`);
    }
  };

  const suggestedQuestions = ['home.sug1', 'home.sug2', 'home.sug3', 'home.sug4'].map(k => t(k));

  /* Info Kampus: tiga info terbaru yang masih tayang (tanggal & ringkasan disusun backend sesuai bahasa). */
  const [upcoming, setUpcoming] = useState([]);
  useEffect(() => {
    api('/api/events/latest?limit=3').then(rows => setUpcoming(Array.isArray(rows) ? rows : [])).catch(() => setUpcoming([]));
  }, [lang]);

  /* Most recent conversations from the account, to pick up where they left off. */
  const [recentChats, setRecentChats] = useState([]);
  useEffect(() => {
    listConversations().then(rows => setRecentChats(rows.slice(0, 3))).catch(() => {});
  }, []);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) handleSearch(e);
  };

  return (
    <div className="dashboard-page">
      <TopHeader title={welcomeText()} />

      <div className="dashboard-content">
        <p className="dashboard-intro">
          {t('home.intro')}
        </p>

        <section className="dashboard-main-section">
          <Card padding="lg" className="primary-question-card">
            <h2 className="question-card-title">{t('home.askTitle')}</h2>
            
            <form onSubmit={handleSearch} className="question-form">
              <textarea
                className="question-textarea"
                placeholder={t('home.askPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={4}
              />
              <span className="question-hint">{t('home.askHint')}</span>
              <div className="form-actions">
                <Button type="submit" size="md" disabled={!query.trim()}>
                  {t('home.askButton')}
                </Button>
              </div>
            </form>
          </Card>
        </section>

        {upcoming.length > 0 && (
          <section className="dashboard-events">
            <div className="dashboard-events-head">
              <h3 className="section-subtitle">{t('info.homeTitle')}</h3>
              <Link to="/info" className="dashboard-events-all">{t('info.homeAll')} <ArrowRight size={14} /></Link>
            </div>
            <div className="dashboard-events-list">
              {upcoming.map((ev, i) => (
                <EventCard key={ev.id} event={ev} variant="compact" featured={i === 0} featuredLabel={t('info.newest')} />
              ))}
            </div>
          </section>
        )}

        {recentChats.length > 0 && (
          <section className="dashboard-recent">
            <h3 className="section-subtitle">{t('home.continue')}</h3>
            <ul className="recent-list">
              {recentChats.map(chat => (
                <li key={chat.id}>
                  <Link to={`/assistant?chatId=${chat.id}`} className="recent-item">
                    <MessageSquare size={16} />
                    <span className="recent-title">{chat.title}</span>
                    <span className="recent-count tabular">{t('history.messages', { n: chat.message_count })}</span>
                    <ArrowRight size={14} className="recent-arrow" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="dashboard-suggestions">
          <h3 className="section-subtitle">{t('chat.sugTitle')}</h3>
          <div className="suggestions-grid">
            {suggestedQuestions.map((q, idx) => (
              <Card 
                key={idx} 
                className="suggestion-card" 
                onClick={() => navigate(`/assistant?q=${encodeURIComponent(q)}`)}
                padding="md"
              >
                {q}
              </Card>
            ))}
          </div>
        </section>

        <section className="dashboard-docs-section">
          <h3 className="section-subtitle">{t('home.docsTitle')}</h3>
          {docsState === 'loading' && <p className="docs-state">{t('home.docsLoading')}</p>}
          {docsState === 'error' && (
            <p className="docs-state">{t('home.docsError')}</p>
          )}
          {docsState === 'ready' && documents.length === 0 && (
            <p className="docs-state">{t('home.docsEmpty')}</p>
          )}
          <div className="docs-grid">
            {documents.slice(0, 3).map(doc => (
              <DocumentCard key={doc.id} document={doc} />
            ))}
          </div>
          {documents.length > 3 && (
            <Link to="/documents" className="docs-more">{t('home.docsAll', { n: documents.length })}</Link>
          )}
        </section>
      </div>
    </div>
  );
};

export default Dashboard;
