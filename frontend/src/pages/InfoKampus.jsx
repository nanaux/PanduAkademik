import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, X, MessageSquare, ArrowRight } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import EventCard from '../components/events/EventCard';
import PandaMascot from '../components/mascot/PandaMascot';
import { SkeletonGrid } from '../components/common/Skeleton';
import { api, auth } from '../api/client';
import { TOPICS, useI18n } from '../i18n';
import { STAGES, TIMELINE, LEVELS, stageLabel } from '../config/stages';
import usePullToRefresh from '../hooks/usePullToRefresh';
import { haptic } from '../native';
import './info-kampus.css';
import './info-hero.css';

/* Dua tampilan: semua info yang masih tayang (terbaru dulu) dan acara bertanggal yang belum lewat
   (terdekat dulu). Filter topik dikirim ke backend; pencarian, mode, dan urutan diproses di layar
   supaya terasa instan. Kata kunci disimpan di alamat (?q=...) agar bisa dibagikan. */
const ALL_TABS = [
  { id: 'latest', path: '/api/events/latest' },
  { id: 'upcoming', path: '/api/events/upcoming' },
  { id: 'saved', path: '/api/me/saved', login: true },     // info yang disimpan pengguna
];
const MODES = ['all', 'online', 'offline'];

/* Jenis info dipisah supaya "lomba dibuka" tidak bercampur dengan "pemenang lomba". */
const GROUPS = ['peluang', 'prestasi', 'kabar'];
const LIMIT = { peluang: 8, prestasi: 6, kabar: 6 };
export const groupOf = (ev) => {
  if (ev.kind === 'hasil') return ['beasiswa', 'karier'].includes(ev.topic) ? 'kabar' : 'prestasi';
  if (ev.kind === 'berita' || ev.kind === 'lainnya') return 'kabar';
  if (ev.kind === 'pengumuman') return ev.registration_url || ev.start_at ? 'peluang' : 'kabar';
  return 'peluang';
};
const QUICK = ['info.quick.beasiswa', 'info.quick.lomba', 'info.quick.lowongan', 'info.quick.porprov', 'info.quick.wisuda'];

/* huruf kecil + tanpa aksen, supaya "Porprov" = "porprov" dan "é" = "e" */
const norm = (s) => (s || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const words = (q) => norm(q).split(/\s+/).filter(w => w.length > 0);

const InfoKampus = () => {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [state, setState] = useState('loading');
  const TABS = ALL_TABS.filter(x => !x.login || auth.isLoggedIn);
  const [tab, setTab] = useState(TABS.some(x => x.id === params.get('tab')) ? params.get('tab') : 'latest');
  const [topic, setTopic] = useState(TOPICS.includes(params.get('topic')) ? params.get('topic') : 'all');
  const [mode, setMode] = useState('all');
  const [group, setGroup] = useState(GROUPS.includes(params.get('jenis')) ? params.get('jenis') : 'all');
  const [stage, setStage] = useState(params.get('tahap') || 'all');
  const [level, setLevel] = useState(LEVELS.includes(params.get('tingkat')) ? params.get('tingkat') : 'all');
  const stages = STAGES[topic] || null;
  // Ganti topik -> tahap lama tidak berlaku lagi.
  const firstTopic = useRef(true);
  useEffect(() => {
    if (firstTopic.current) { firstTopic.current = false; return; }
    setStage('all');
    if (STAGES[topic]) setGroup('all');
  }, [topic]);
  const [sort, setSort] = useState('default');
  const [query, setQuery] = useState(params.get('q') || '');
  const [debounced, setDebounced] = useState(query);
  const inputRef = useRef(null);
  /* Tautan yang dibagikan: /info?id=12 -> info itu tampil paling atas. */
  const sharedId = Number(params.get('id')) || null;
  const [shared, setShared] = useState(null);
  useEffect(() => {
    if (!sharedId) { setShared(null); return; }
    api(`/api/events/${sharedId}`).then(setShared).catch(() => setShared(false));
  }, [sharedId, lang]);
  const closeShared = () => { const next = new URLSearchParams(params); next.delete('id'); setParams(next, { replace: true }); };

  const load = () => {
    setState('loading');
    const { path } = TABS.find(x => x.id === tab);
    const q = new URLSearchParams({ limit: '100' });
    if (topic !== 'all' && tab !== 'saved') q.set('topic', topic);
    api(tab === 'saved' ? path : `${path}?${q}`)
      .then(rows => { setEvents(Array.isArray(rows) ? rows : []); setState('ready'); })
      .catch(() => setState('error'));
  };
  const { pull, ready } = usePullToRefresh(() => { haptic(); load(); });
  // Tanggal & ringkasan disusun backend sesuai bahasa -> muat ulang saat bahasa berganti.
  useEffect(load, [lang, tab, topic]);
  // Di tab "Disimpan", batal-simpan langsung menghilangkan kartunya.
  useEffect(() => {
    if (tab !== 'saved') return undefined;
    window.addEventListener('pandu_saved_update', load);
    return () => window.removeEventListener('pandu_saved_update', load);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ketik -> tunggu sebentar -> saring (tidak berat di HP); simpan ke alamat.
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query), 180);
    return () => clearTimeout(id);
  }, [query]);
  useEffect(() => {
    const next = new URLSearchParams(params);
    debounced.trim() ? next.set('q', debounced.trim()) : next.delete('q');
    topic !== 'all' ? next.set('topic', topic) : next.delete('topic');
    tab !== 'latest' ? next.set('tab', tab) : next.delete('tab');
    group !== 'all' ? next.set('jenis', group) : next.delete('jenis');
    stage !== 'all' && stages ? next.set('tahap', stage) : next.delete('tahap');
    level !== 'all' ? next.set('tingkat', level) : next.delete('tingkat');
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [debounced, topic, tab, group, stage, level]); // eslint-disable-line react-hooks/exhaustive-deps

  // "/" untuk langsung mengetik di kotak cari (seperti di banyak situs).
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && !e.target.isContentEditable) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const terms = useMemo(() => words(debounced), [debounced]);

  const base = useMemo(() => {
    let rows = events;
    if (tab === 'saved' && topic !== 'all') rows = rows.filter(ev => ev.topic === topic);
    if (mode !== 'all') rows = rows.filter(ev => ev.mode === mode || ev.mode === 'hybrid');
    if (stages && stage !== 'all') rows = rows.filter(ev => ev.stage === stage);
    if (level !== 'all') rows = rows.filter(ev => ev.level === level);
    if (terms.length) {
      rows = rows
        .map(ev => {
          const title = norm(ev.title);
          const hay = [title, norm(ev.summary), norm(ev.content), norm(ev.organizer), norm(ev.location),
                       norm(t(`topic.${ev.topic}`)), norm(ev.when_text)].join(' \u0001 ');
          if (!terms.every(w => hay.includes(w))) return null;
          // judul yang cocok tampil lebih dulu
          const score = terms.reduce((n, w) => n + (title.includes(w) ? 3 : 1), 0);
          return { ev, score };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .map(x => x.ev);
    }
    if (sort === 'date') {
      rows = [...rows].sort((a, b) => (a.start_at ? Date.parse(a.start_at) : Infinity) - (b.start_at ? Date.parse(b.start_at) : Infinity));
    } else if (sort === 'az') {
      rows = [...rows].sort((a, b) => (a.title || '').localeCompare(b.title || '', lang));
    }
    return rows;
  }, [events, mode, terms, sort, lang, t, tab, topic, stage, stages, level]);

  /* Jumlah per tahap / tingkat (sebelum saring tahap/tingkat itu sendiri). */
  const stageCounts = useMemo(() => {
    const c = {};
    events.forEach(ev => { if (ev.topic === topic && ev.stage) c[ev.stage] = (c[ev.stage] || 0) + 1; });
    return c;
  }, [events, topic]);
  const levelCounts = useMemo(() => {
    const c = {};
    events.forEach(ev => { if (ev.level && (topic === 'all' || ev.topic === topic)) c[ev.level] = (c[ev.level] || 0) + 1; });
    return c;
  }, [events, topic]);
  const showLevels = (!STAGES[topic] && group === 'prestasi') || (topic === 'lomba' && stage === 'hasil');

  /* Linimasa program: tahap mana saja yang sudah diumumkan untuk program yang sama. */
  const timelines = useMemo(() => {
    const byProg = {};
    events.forEach(ev => {
      const order = TIMELINE[ev.topic];
      if (!ev.program || !order || !order.includes(ev.stage)) return;
      (byProg[ev.program] ||= { topic: ev.topic, have: new Set() }).have.add(ev.stage);
    });
    const out = {};
    Object.entries(byProg).forEach(([program, { topic: tp, have }]) => {
      const order = TIMELINE[tp];
      const last = Math.max(...[...have].map(x => order.indexOf(x)));
      out[program] = { program, steps: order.map((st, i) => ({ stage: st, done: i <= last })) };
    });
    return out;
  }, [events]);
  const tl = (ev) => (ev.program && TIMELINE[ev.topic]?.includes(ev.stage) ? timelines[ev.program] : undefined);

  const counts = useMemo(() => {
    const c = { all: base.length, peluang: 0, prestasi: 0, kabar: 0 };
    base.forEach(ev => { c[groupOf(ev)] += 1; });
    return c;
  }, [base]);
  const visible = useMemo(() => (group === 'all' ? base : base.filter(ev => groupOf(ev) === group)), [base, group]);

  const searching = terms.length > 0;
  const firstLabel = tab === 'upcoming' ? t('info.nearest') : t('info.newest');
  const filtersActive = searching || mode !== 'all' || topic !== 'all' || group !== 'all' || stage !== 'all' || level !== 'all';
  const reset = () => { setQuery(''); setDebounced(''); setMode('all'); setTopic('all'); setSort('default'); setGroup('all'); setStage('all'); setLevel('all'); };
  /* Tampilan bersekat (Pendaftaran / Prestasi / Berita) untuk penjelajahan biasa; daftar rata saat mencari/mengurutkan. */
  const sectioned = group === 'all' && !searching && sort === 'default' && tab !== 'saved' && !(stages && stage !== 'all');
  /* Topik bertahap (beasiswa, lomba, karier, akademik): bagian per tahap; selain itu per jenis. */
  const byStage = Boolean(stages) && stage === 'all';
  const ROW_STAGES = ['hasil', 'info', 'pelaksanaan', 'nilai', 'layanan'];
  const sections = byStage
    ? stages.map(st => ({ id: st, rows: visible.filter(ev => ev.stage === st), title: stageLabel(t, topic, st), desc: null,
                          variant: ROW_STAGES.includes(st) ? 'row' : 'full' }))
    : GROUPS.map(g => ({ id: g, rows: visible.filter(ev => groupOf(ev) === g), title: t(`info.group.${g}`),
                         desc: t(`info.groupDesc.${g}`), variant: g === 'peluang' ? 'full' : 'row' }));
  const flatRow = stages ? ROW_STAGES.includes(stage) : (group === 'prestasi' || group === 'kabar');
  const pickGroup = (g) => { setGroup(g); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <div className="info-page">
      <TopHeader title={t('info.title')} />
      {pull > 0 && (
        <div className="info-ptr" style={{ height: pull }} aria-hidden="true">
          <span className={`info-ptr-dot${ready ? ' is-ready' : ''}`} style={{ transform: `rotate(${pull * 4}deg)` }} />
          <span>{ready ? t('info.releaseRefresh') : t('info.pullRefresh')}</span>
        </div>
      )}
      <div className="info-body">
        <section className="info-hero">
        <h2 className="info-hero-title">{t('info.title')}</h2>
        <p className="info-intro">{t('info.intro')}</p>

        <form className="info-search" role="search" onSubmit={e => { e.preventDefault(); setDebounced(query); }}>
          <Search size={18} className="info-search-icon" aria-hidden="true" />
          <input ref={inputRef} type="search" value={query} onChange={e => setQuery(e.target.value)}
                 placeholder={t('info.searchPh')} aria-label={t('info.searchAria')}
                 enterKeyHint="search" autoComplete="off" />
          {query && (
            <button type="button" className="info-search-clear" onClick={() => { setQuery(''); setDebounced(''); inputRef.current?.focus(); }}
                    aria-label={t('info.clear')}>
              <X size={16} />
            </button>
          )}
          <kbd className="info-search-kbd" aria-hidden="true">/</kbd>
        </form>
        {!searching && (
          <div className="info-quick" aria-label={t('info.quickAria')}>
            <span>{t('info.quickLabel')}</span>
            {QUICK.map(k => (
              <button key={k} type="button" className="info-quick-btn" onClick={() => { setQuery(t(k)); setDebounced(t(k)); }}>
                {t(k)}
              </button>
            ))}
          </div>
        )}
        </section>

        <div className="info-toolbar">
          <div className="info-tabs" role="tablist" aria-label={t('info.tabsAria')}>
            {TABS.map(x => (
              <button key={x.id} id={`info-tab-${x.id}`} type="button" role="tab" aria-selected={tab === x.id}
                      className={`info-tab${tab === x.id ? ' is-on' : ''}`} onClick={() => setTab(x.id)}>
                {t(`info.tab.${x.id}`)}
              </button>
            ))}
          </div>
          <div className="info-toolbar-right">
            <label className="info-sort">
              <span className="sr-only">{t('info.sortAria')}</span>
              <select value={sort} onChange={e => setSort(e.target.value)} aria-label={t('info.sortAria')}>
                <option value="default">{tab === 'upcoming' ? t('info.sort.nearest') : tab === 'saved' ? t('info.sort.savedOrder') : t('info.sort.newest')}</option>
                <option value="date">{t('info.sort.date')}</option>
                <option value="az">{t('info.sort.az')}</option>
              </select>
            </label>
          </div>
        </div>

        <div className="info-filters" role="group" aria-label={t('info.filterAria')}>
          {['all', ...TOPICS].map(id => (
            <button key={id} type="button" className={`info-chip${topic === id ? ' is-on' : ''}`}
                    aria-pressed={topic === id} onClick={() => setTopic(id)}>
              {id === 'all' ? t('common.all') : t(`topic.${id}`)}
            </button>
          ))}
        </div>

        {stages && (
          <div className="info-subfilters" role="group" aria-label={t('info.stageAria')}>
            {['all', ...stages].filter(st => st === 'all' || stageCounts[st]).map(st => (
              <button key={st} type="button" aria-pressed={stage === st} className={`info-sub${stage === st ? ' is-on' : ''} st-${st}`}
                      onClick={() => setStage(st)}>
                {st !== 'all' && <span className="info-sub-dot" aria-hidden="true" />}
                {st === 'all' ? (topic === 'akademik' ? t('info.subAll') : t('info.stageAll')) : stageLabel(t, topic, st)}
                {st !== 'all' && <span className="info-sub-n tabular">{stageCounts[st]}</span>}
              </button>
            ))}
          </div>
        )}
        {showLevels && (
          <div className="info-subfilters" role="group" aria-label={t('info.levelAria')}>
            {['all', ...LEVELS].filter(lv => lv === 'all' || levelCounts[lv]).map(lv => (
              <button key={lv} type="button" aria-pressed={level === lv} className={`info-sub${level === lv ? ' is-on' : ''}`}
                      onClick={() => setLevel(lv)}>
                {lv === 'all' ? t('info.levelAll') : t(`level.${lv}`)}
                {lv !== 'all' && <span className="info-sub-n tabular">{levelCounts[lv]}</span>}
              </button>
            ))}
          </div>
        )}

        <div className="info-groupbar">
          {!stages && (
            <div className="info-groups" role="tablist" aria-label={t('info.groupAria')}>
            {['all', ...GROUPS].map(g => (
              <button key={g} type="button" role="tab" aria-selected={group === g}
                      className={`ik-group${group === g ? ' is-on' : ''}`} onClick={() => setGroup(g)}>
                {t(`info.group.${g}`)}
                {state === 'ready' && <span className="ik-group-n tabular">{counts[g]}</span>}
              </button>
            ))}
          </div>
          )}
          <div className="info-seg" role="group" aria-label={t('info.modeAria')}>
              {MODES.map(m => (
                <button key={m} type="button" aria-pressed={mode === m} className={`info-seg-btn${mode === m ? ' is-on' : ''}`}
                        onClick={() => setMode(m)}>
                  {m === 'all' ? t('info.modeAll') : t(`mode.${m}`)}
                </button>
              ))}
            </div>
        </div>

        {sharedId && shared && (
          <section className="info-shared" aria-labelledby="info-shared-h">
            <header className="info-section-head">
              <h2 id="info-shared-h">{t('info.sharedTitle')}</h2>
              <button type="button" className="info-see-all" onClick={closeShared}>{t('info.sharedClose')}</button>
            </header>
            <div className="info-shared-card"><EventCard event={shared} variant="full" timeline={tl(shared)} /></div>
          </section>
        )}
        {sharedId && shared === false && <p className="info-count" role="status">{t('info.sharedGone')}</p>}

        {state === 'loading' && (
          <SkeletonGrid count={6} className="info-grid" label={t('info.loading')} />
        )}
        {state === 'error' && (
          <div className="info-state is-error" role="alert">
            <p>{t('info.error')}</p>
            <button type="button" className="info-retry" onClick={load}>{t('common.retry')}</button>
          </div>
        )}
        {state === 'ready' && visible.length === 0 && (
          <div className="info-empty">
            <PandaMascot mood="welcome" size={110} />
            {filtersActive ? (
              <>
                <h2>{searching ? t('info.noResultsTitle', { q: debounced.trim() }) : t('info.noFilterTitle')}</h2>
                <p>{t('info.noResultsText')}</p>
                <div className="info-empty-actions">
                  <button type="button" className="info-retry" onClick={reset}>{t('info.resetFilters')}</button>
                  {searching && (
                    <Link className="info-ask" to={`/assistant?new=1&q=${encodeURIComponent(debounced.trim())}`}>
                      <MessageSquare size={16} aria-hidden="true" /> {t('info.askPandu')}
                    </Link>
                  )}
                </div>
              </>
            ) : (
              <>
                <h2>{tab === 'saved' ? t('info.emptySavedTitle') : tab === 'upcoming' ? t('info.emptyUpcomingTitle') : t('info.emptyTitle')}</h2>
                <p>{tab === 'saved' ? t('info.emptySavedText') : t('info.emptyText')}</p>
              </>
            )}
          </div>
        )}
        {state === 'ready' && visible.length > 0 && (
          <>
            <div className="info-count-row">
              <p className="info-count tabular" aria-live="polite">
                {searching
                  ? t('info.results', { n: visible.length, q: debounced.trim() })
                  : t(tab === 'upcoming' ? 'info.countUpcoming' : tab === 'saved' ? 'info.countSaved' : 'info.count', { n: visible.length })}
              </p>
              {filtersActive && <button type="button" className="info-reset-link" onClick={reset}>{t('info.resetFilters')}</button>}
            </div>
            {sectioned ? sections.filter(sec => sec.rows.length > 0).map((sec, si) => {
              const lim = sec.variant === 'full' ? 8 : 6;
              return (
                <section key={sec.id} className={`info-section is-${sec.id}`} aria-labelledby={`info-sec-${sec.id}`}>
                  <header className="info-section-head">
                    <div>
                      <h2 id={`info-sec-${sec.id}`}>{sec.title} <span className="tabular">{sec.rows.length}</span></h2>
                      {sec.desc && <p>{sec.desc}</p>}
                    </div>
                    {sec.rows.length > lim && (
                      <button type="button" className="info-see-all"
                              onClick={() => { if (byStage) setStage(sec.id); else setGroup(sec.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                        {t('info.seeAllN', { n: sec.rows.length })} <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    )}
                  </header>
                  <div className={sec.variant === 'full' ? 'info-grid' : 'info-list'}>
                    {sec.rows.slice(0, lim).map((ev, i) => (
                      <EventCard key={ev.id} event={ev} variant={sec.variant} featured={si === 0 && i === 0 && sec.variant === 'full'}
                                 featuredLabel={firstLabel} highlight={terms} timeline={tl(ev)} hideTopic={topic !== 'all'} />
                    ))}
                  </div>
                </section>
              );
            }) : (
              <div className={flatRow ? 'info-list' : 'info-grid'}>
                {visible.map((ev, i) => (
                  <EventCard key={ev.id} event={ev}
                             variant={flatRow ? 'row' : 'full'}
                             featured={i === 0 && !searching && sort === 'default' && tab !== 'saved' && !flatRow && (group === 'peluang' || Boolean(stages))}
                             featuredLabel={firstLabel} highlight={terms} timeline={tl(ev)} hideTopic={topic !== 'all'} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default InfoKampus;
