import React, { useState, useEffect } from 'react';
import { Search, Filter, BookOpen, Database, RefreshCw } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import DocumentCard from '../components/document/DocumentCard';
import { EmptyState } from '../components/common/StateUI';
import { SkeletonGrid } from '../components/common/Skeleton';
import { api, mapDocument } from '../api/client';
import { useI18n } from '../i18n';

/* Topik bersama dokumen resmi & Info Kampus (label: common.js topic.*). */
const TOPICS = ['akademik', 'maba', 'kkn', 'beasiswa', 'lomba', 'seminar', 'karier', 'berita'];
import './Documents.css';

const ALL = '__all__';

const Documents = () => {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(ALL);
  const [topic, setTopic] = useState(ALL);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api('/api/documents/public')
      .then(rows => setDocuments(rows.map(mapDocument)))
      .catch(e => console.error('load documents failed:', e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const filteredDocs = documents.filter(doc => {
    const matchesSearch = doc.name.toLowerCase().includes(query.toLowerCase());
    const matchesFilter = filter === ALL || doc.category === filter;
    const matchesTopic = topic === ALL || (doc.topic || 'akademik') === topic;
    return matchesSearch && matchesFilter && matchesTopic;
  });

  /* Kategori diambil dari dokumen yang ada (nama kategori dari admin, tidak diterjemahkan). */
  const categories = [...new Set(documents.map(d => d.category).filter(Boolean))].sort();

  /* Chip topik hanya untuk topik yang benar-benar ada dokumennya. */
  const topics = TOPICS.filter(x => documents.some(d => (d.topic || 'akademik') === x));

  const totalPages = documents.reduce((sum, doc) => sum + (parseInt(doc.pages) || 0), 0);

  return (
    <div className="documents-page">
      <TopHeader title={t('docs.title')} />

      <div className="documents-content-wrapper">
        
        {/* Page Hero Description */}
        <div className="docs-hero">
          <h1 className="docs-hero-title">{t('docs.heroTitle')}</h1>
          <p className="docs-hero-subtitle">
            {t('docs.heroText')}
          </p>
        </div>

        {/* Global Stats/Status Block */}
        <div className="docs-stats-board">
          <div className="doc-stat-item">
            <div className="stat-icon-wrap bg-blue"><BookOpen size={20} /></div>
            <div className="stat-info">
              <span className="stat-num">{documents.length}</span>
              <span className="stat-lbl">{t('docs.statTotal')}</span>
            </div>
          </div>
          <div className="doc-stat-item">
            <div className="stat-icon-wrap bg-accent bg-purple"><Database size={20} /></div>
            <div className="stat-info">
              <span className="stat-num">{totalPages}</span>
              <span className="stat-lbl">{t('docs.statPages')}</span>
            </div>
          </div>
          <div className="doc-stat-item">
            <div className="stat-icon-wrap bg-green"><RefreshCw size={20} /></div>
            <div className="stat-info">
              <span className="stat-num sync-ok">{t('docs.statSynced')}</span>
              <span className="stat-lbl">{t('docs.statDb')}</span>
            </div>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="docs-toolbar card-elevated">
          <div className="docs-toolbar-left">
            <h2 className="toolbar-title">{t('docs.listTitle')}</h2>
          </div>
          <div className="docs-toolbar-right">
            <div className="search-wrapper">
              <Search size={18} className="search-icon" />
              <input 
                type="text" 
                placeholder={t('docs.searchPlaceholder')}
                aria-label={t('docs.searchPlaceholder')}
                className="docs-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            
            <div className="filter-wrapper">
              <Filter size={18} className="filter-icon" />
              <select 
                className="docs-filter-select"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label={t('docs.filterLabel')}
              >
                <option value={ALL}>{t('docs.allCategories')}</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
        </div>

        {topics.length > 1 && (
          <div className="docs-topic-chips" role="group" aria-label={t('docs.topicFilterLabel')}>
            {[ALL, ...topics].map(x => (
              <button key={x} type="button" className={`docs-topic-chip${topic === x ? ' is-on' : ''}`}
                      aria-pressed={topic === x} onClick={() => setTopic(x)}>
                {x === ALL ? t('docs.allTopics') : t(`topic.${x}`)}
              </button>
            ))}
          </div>
        )}

        {/* Document Grid */}
        {loading ? <SkeletonGrid count={6} poster={false} className="docs-grid" label={t('common.loading')} /> : filteredDocs.length > 0 ? (
          <div className="docs-grid">
            {filteredDocs.map(doc => (
              <DocumentCard key={doc.id} document={doc} />
            ))}
          </div>
        ) : (
          <div className="docs-empty-state-wrapper">
            <EmptyState 
              title={t('docs.emptyTitle')}
              description={t('docs.emptyText')}
            />
          </div>
        )}

      </div>
    </div>
  );
};

export default Documents;
