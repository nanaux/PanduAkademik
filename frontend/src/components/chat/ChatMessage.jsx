import React, { useState } from 'react';
import { ShieldCheck, Copy, Check, Phone, ThumbsUp, ThumbsDown, FileText, Flag } from 'lucide-react';
import { Link } from 'react-router-dom';
import CitationCard from '../citation/CitationCard';
import EventCard from '../events/EventCard';
import PandaMascot from '../mascot/PandaMascot';
import { api } from '../../api/client';
import './ChatMessage.css';
import BrandMark from '../brand/BrandMark';
import { useI18n } from '../../i18n';

const ChatMessage = ({ message, question = '' }) => {
  const { t } = useI18n();
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  /* Pertanyaan acara: kartu Info Kampus menggantikan kutipan dokumen. null = jawaban biasa. */
  const events = Array.isArray(message.events) ? message.events : null;
  const citations = events ? [] : (message.citations || []);
  const isRefusal = Boolean(message.isRefusal);
  const isError = Boolean(message.isError);
  const privateDoc = message.privateDoc || null;   // name of the student's own PDF, if asked about one
  const [vote, setVote] = useState(message.feedback ?? null);

  /* Feedback lands on the anonymous query log and feeds the admin
     dashboard's positive/negative count. Clicking the same thumb again
     withdraws the vote. */
  const sendFeedback = async (value) => {
    if (!message.logId) return;
    const next = vote === value ? 0 : value;
    const previous = vote;
    setVote(next || null);
    try {
      await api(`/api/chat/${message.logId}/feedback`, { method: 'POST', body: { value: next } });
    } catch {
      setVote(previous);
    }
  };

  /* Laporkan jawaban ke admin: halaman Bantuan dengan pertanyaan & id log terisi. */
  const reportUrl = `/help?cat=jawaban${question ? `&q=${encodeURIComponent(question.slice(0, 500))}` : ''}`
    + `${message.logId ? `&log=${message.logId}` : ''}#hubungi`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* Clipboard blocked - the text stays selectable on the page. */
    }
  };

  /* Answers arrive as plain text; keep the author's paragraph breaks instead
     of flattening everything into one block. */
  const paragraphs = String(message.content || '')
    .split(events ? /\n+/ : /\n{2,}/)     // jawaban Info Kampus: tiap baris = satu paragraf
    .map(part => part.trim())
    .filter(Boolean);

  if (isUser) {
    return (
      <div className="chat-message-row user-row">
        <div className="chat-bubble user-bubble">
          <div className="chat-message-content">
            {paragraphs.map((text, i) => <p key={i}>{text}</p>)}
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="chat-message-row assistant-row">
        <div className="chat-bubble assistant-bubble error-bubble" role="alert">
          <div className="assistant-message-header">
            <PandaMascot mood="error" size={44} className="is-avatar" />
            <div className="assistant-meta">
              <span className="assistant-name">Pandu</span>
              <span className="assistant-role">{t('chat.unanswered')}</span>
            </div>
          </div>
          <div className="chat-message-content"><p>{message.content}</p></div>
        </div>
      </div>
    );
  }

  return (
    <div className="chat-message-row assistant-row">
      <div className={`chat-bubble assistant-bubble${isRefusal ? ' refusal-bubble' : ''}`}>
        <div className="assistant-message-header">
          {isRefusal ? (
            <PandaMascot mood="refused" size={44} className="is-avatar" />
          ) : (
            <BrandMark size={36} bare />
          )}
          <div className="assistant-meta">
            <span className="assistant-name">Pandu</span>
            <span className="assistant-role">{t('chat.role')}</span>
          </div>
          {isRefusal ? (
            <div className="answer-badge refusal">{privateDoc ? t('chat.notInYourDoc') : t('chat.notFound')}</div>
          ) : privateDoc ? (
            <div className="answer-badge private" title={privateDoc}>
              <FileText size={14} /> {t('chat.fromYourDoc')}
            </div>
          ) : citations.length > 0 ? (
            <div className="answer-badge verified">
              <ShieldCheck size={14} /> {t('chat.officialSources', { n: citations.length })}
            </div>
          ) : null}
        </div>

        <div className="chat-message-content">
          {paragraphs.map((text, i) => <p key={i}>{text}</p>)}
        </div>

        {/* A refusal is a feature, not an error: it means no verified document
            covered the question. Say so, and give the student a next step. */}
        {privateDoc && !isRefusal && (
          <p className="private-note">
            {t('chat.privateNoteBefore')}<strong>{privateDoc}</strong>{t('chat.privateNoteAfter')}
          </p>
        )}

        {isRefusal && !privateDoc && (
          <div className="refusal-next">
            <p>{t('chat.refusalNext')}</p>
            <Link to={`/help?cat=info${question ? `&q=${encodeURIComponent(question.slice(0, 500))}` : ''}#hubungi`} className="refusal-action">
              <Phone size={14} /> {t('chat.contactUnit')}
            </Link>
          </div>
        )}

        {events && (
          <div className="message-events">
            {events.map((ev, idx) => (
              <EventCard key={ev.id ?? idx} event={ev} variant="compact" featured={idx === 0}
                         featuredLabel={events.every(e => e.start_at) ? t('info.nearest') : t('info.newest')} />
            ))}
            <Link to="/info" className="message-events-link">{t('info.seeAll')} →</Link>
          </div>
        )}

        {citations.length > 0 && (
          <div className="message-citations">
            <div className="citations-heading">
              <span className="eyebrow">{t('chat.basis')}</span>
              <span className="citations-count tabular">{t('chat.citationsCount', { n: citations.length })}</span>
            </div>
            {citations.map((citation, idx) => (
              <CitationCard key={idx} citation={citation} index={idx + 1} />
            ))}
          </div>
        )}

        <div className="message-actions">
          {!isRefusal && (
            <button type="button" className="message-action" onClick={copy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? t('chat.copied') : t('chat.copy')}
            </button>
          )}
          {message.logId && (
            <div className="message-vote" role="group" aria-label={t('chat.helpfulAria')}>
              <span className="message-vote-label">{t('chat.helpful')}</span>
              <button
                type="button"
                className={`message-action${vote === 1 ? ' is-active up' : ''}`}
                aria-pressed={vote === 1}
                onClick={() => sendFeedback(1)}
              >
                <ThumbsUp size={14} /> {t('common.yes')}
              </button>
              <button
                type="button"
                className={`message-action${vote === -1 ? ' is-active down' : ''}`}
                aria-pressed={vote === -1}
                onClick={() => sendFeedback(-1)}
              >
                <ThumbsDown size={14} /> {t('common.no')}
              </button>
            </div>
          )}
          {!isError && (
            <Link to={reportUrl} className={`message-action message-report${vote === -1 ? ' is-suggested' : ''}`}>
              <Flag size={14} aria-hidden="true" /> {vote === -1 ? t('support.reportWrong') : t('support.report')}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatMessage;
