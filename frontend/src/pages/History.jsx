import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MessageSquare, Pencil, Trash2, Check, X, Plus } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import PandaMascot from '../components/mascot/PandaMascot';
import { deleteConversation, listConversations, renameConversation } from '../api/history';
import { formatWhen, parseServerDate } from '../utils/time';
import { useI18n } from '../i18n';
import './history.css';

/* Group by how long ago, the way people remember chats. */
const bucket = (value) => {
  const d = parseServerDate(value);
  if (!d) return 'older';
  const start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(new Date()) - start(d)) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return 'week';
  if (days < 31) return 'month';
  return 'older';
};
const ORDER = ['today', 'yesterday', 'week', 'month', 'older'];   // label: history.group.<id>

const History = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('loading');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');

  const load = () => listConversations()
    .then(r => { setRows(r); setState('ready'); })
    .catch(() => setState('error'));

  useEffect(() => {
    load();
    window.addEventListener('pandu_history_update', load);
    return () => window.removeEventListener('pandu_history_update', load);
  }, []);

  const visible = rows.filter(r => !q || `${r.title} ${r.preview}`.toLowerCase().includes(q.toLowerCase()));
  const groups = useMemo(() => {
    const g = {};
    visible.forEach(r => { (g[bucket(r.updated_at)] = g[bucket(r.updated_at)] || []).push(r); });
    return ORDER.filter(k => g[k]).map(k => [k, g[k]]);
  }, [visible]);

  const saveTitle = async (id) => {
    const t = title.trim();
    if (t) await renameConversation(id, t).catch(() => {});
    setEditing(null);
  };

  const remove = async (row) => {
    if (!window.confirm(t('history.confirmDelete', { title: row.title }))) return;
    await deleteConversation(row.id).catch(() => {});
  };

  return (
    <div className="history-page">
      <TopHeader title={t('history.title')} />
      <div className="history-body">
        <div className="history-toolbar">
          <div className="history-search">
            <Search size={16} aria-hidden="true" />
            <label htmlFor="history-q" className="sr-only">{t('history.searchLabel')}</label>
            <input id="history-q" type="search" placeholder={t('history.searchPlaceholder')} value={q} onChange={e => setQ(e.target.value)} />
          </div>
          <button type="button" className="history-new" onClick={() => navigate(`/assistant?new=${Date.now()}`)}>
            <Plus size={16} /> {t('history.newChat')}
          </button>
        </div>

        {state === 'loading' && <div className="history-empty"><PandaMascot mood="history" size={96} caption /></div>}
        {state === 'error' && <p className="history-note">{t('history.loadError')}</p>}
        {state === 'ready' && rows.length === 0 && (
          <div className="history-empty">
            <PandaMascot mood="welcome" size={110} />
            <h3>{t('history.emptyTitle')}</h3>
            <p>{t('history.emptyText')}</p>
            <button type="button" className="history-new" onClick={() => navigate('/assistant')}>{t('history.start')}</button>
          </div>
        )}
        {state === 'ready' && rows.length > 0 && visible.length === 0 && (
          <p className="history-note">{t('history.noMatch', { q })}</p>
        )}

        {groups.map(([label, items]) => (
          <section key={label} className="history-group">
            <h2 className="eyebrow">{t(`history.group.${label}`)}</h2>
            <ul>
              {items.map(r => (
                <li key={r.id} className="history-row">
                  {editing === r.id ? (
                    <form className="history-edit" onSubmit={e => { e.preventDefault(); saveTitle(r.id); }}>
                      <label htmlFor={`t-${r.id}`} className="sr-only">{t('history.titleLabel')}</label>
                      <input id={`t-${r.id}`} autoFocus value={title} maxLength={200} onChange={e => setTitle(e.target.value)} />
                      <button type="submit" aria-label={t('history.saveTitle')}><Check size={16} /></button>
                      <button type="button" aria-label={t('common.cancel')} onClick={() => setEditing(null)}><X size={16} /></button>
                    </form>
                  ) : (
                    <>
                      <button type="button" className="history-open" onClick={() => navigate(`/assistant?chatId=${r.id}`)}>
                        <MessageSquare size={18} />
                        <span className="history-text">
                          <strong>{r.title}</strong>
                          <span>{r.preview}</span>
                        </span>
                        <span className="history-meta tabular">{formatWhen(r.updated_at)} · {t('history.messages', { n: r.message_count })}</span>
                      </button>
                      <div className="history-actions">
                        <button type="button" aria-label={t('history.rename')} title={t('history.rename')} onClick={() => { setEditing(r.id); setTitle(r.title); }}>
                          <Pencil size={15} />
                        </button>
                        <button type="button" className="danger" aria-label={t('common.delete')} title={t('common.delete')} onClick={() => remove(r)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};

export default History;
