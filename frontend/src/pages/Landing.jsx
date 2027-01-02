import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MessageSquare, ShieldCheck, FileText, Send, BookOpen, Menu, X,
  Search, Quote, ArrowRight, ChevronDown, ScanSearch, ListChecks,
} from 'lucide-react';
import { api, auth, loginUrl, mapCitation, mapDocument } from '../api/client';
import { AUTH_CONFIG } from '../config/uploads';
import PandaMascot from '../components/mascot/PandaMascot';
import './landing.css';
import BrandMark from '../components/brand/BrandMark';
import LanguageSwitcher from '../components/i18n/LanguageSwitcher';
import ThemeSwitcher from '../components/theme/ThemeSwitcher';
import { useI18n } from '../i18n';
import Hero3D from '../components/landing/Hero3D';
import { Statement, PosterRail, Features, Numbers, ClosingCta, useReveal, useShowcaseEvents } from '../components/landing/Showcase';

const NAV = [
  { id: 'beranda', label: 'landing.nav.beranda' },
  { id: 'cara-kerja', label: 'landing.nav.caraKerja' },
  { id: 'dokumen', label: 'landing.nav.dokumen' },
  { id: 'faq', label: 'landing.nav.faq' },
];

/* Drawn from the documents in the registry, so a demo question has a real
   chance of matching an indexed passage. */
const SAMPLE_QUESTIONS = ['landing.sample1', 'landing.sample2', 'landing.sample3'];

/* What actually happens between a question and an answer - the same stages
   as app/rag/pipeline.py on the backend. Text lives in i18n/locales/public.js. */
const STEPS = [
  { icon: MessageSquare, key: 'landing.step1' },
  { icon: Search, key: 'landing.step2' },
  { icon: ScanSearch, key: 'landing.step3' },
  { icon: ListChecks, key: 'landing.step4' },
];

/* Built-in FAQ: shown when the server is down, and in English/Chinese
   (admin-managed FAQ entries are written in Indonesian). */
const FAQ_KEYS = ['landing.faq1', 'landing.faq2', 'landing.faq3', 'landing.faq4', 'landing.faq5'];

/* ---------------- Live demo ---------------- */

const LiveDemo = () => {
  const navigate = useNavigate();
  const { t, tStatus } = useI18n();
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [state, setState] = useState('idle'); // idle | loading | answer | refused | error
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  const ask = async (text) => {
    const q = text.trim();
    if (q.length < 3 || state === 'loading') return;
    setAsked(q);
    setQuestion('');
    /* Asking is for signed-in UNP students: keep the question and bring it
       along through login, so nothing has to be typed twice. */
    if (AUTH_CONFIG.studentLoginRequired && !auth.isLoggedIn) {
      setState('login');
      return;
    }
    setState('loading');
    try {
      const res = await api('/api/chat/ask', { method: 'POST', body: { question: q } });
      setResult({ ...res, citations: (res.citations || []).map(mapCitation) });
      setState(res.refused ? 'refused' : 'answer');
    } catch (e) {
      const unreachable = e instanceof TypeError || /^Error 5\d\d$/.test(e.message);
      setResult({ error: unreachable ? t('landing.demo.unreachable') : e.message });
      setState('error');
    }
  };

  const onSubmit = (e) => { e.preventDefault(); ask(question); };
  const cite = result?.citations?.[0];
  const answerText = result?.answer || '';
  const shortAnswer = answerText.length > 280 ? `${answerText.slice(0, 280).trimEnd()}…` : answerText;

  return (
    <div className="demo-card" aria-live="polite">
      <div className="demo-header">
        <span className="demo-dot" aria-hidden="true" />
        <span className="demo-title">{t('landing.demo.title')}</span>
        <span className="demo-tag">{t('landing.demo.tag')}</span>
      </div>

      <div className="demo-body">
        {state === 'idle' && (
          <div className="demo-idle">
            <div className="demo-idle-head">
              <PandaMascot mood="welcome" size={64} />
              <p>{t('landing.demo.idle')}</p>
            </div>
            <div className="demo-chips">
              {SAMPLE_QUESTIONS.map(k => (
                <button key={k} type="button" className="demo-chip" onClick={() => ask(t(k))}>{t(k)}</button>
              ))}
            </div>
          </div>
        )}

        {state !== 'idle' && (
          <div className="demo-user"><span>{asked}</span></div>
        )}

        {state === 'loading' && (
          <div className="demo-bot demo-thinking">
            <PandaMascot mood="searching" size={64} caption />
          </div>
        )}

        {state === 'answer' && (
          <div className="demo-bot">
            <BrandMark size={28} bare />
            <div className="demo-answer">
              <p>{shortAnswer}</p>
              {cite && (
                <div className="demo-cite">
                  <div className="demo-cite-head">
                    <FileText size={13} />
                    <strong>{cite.documentName}</strong>
                    <span className="demo-verified"><ShieldCheck size={11} /> {tStatus('Terverifikasi')}</span>
                  </div>
                  {cite.quote && (
                    <p className="demo-quote"><Quote size={11} /> {cite.quote.length > 160 ? `${cite.quote.slice(0, 160)}…` : cite.quote}</p>
                  )}
                  <div className="demo-cite-meta">
                    {cite.section && cite.section !== '-' && <span><BookOpen size={12} /> {cite.section}</span>}
                    <span><FileText size={12} /> {t('landing.demo.page', { n: cite.page })}</span>
                    {result.citations.length > 1 && <span>{t('landing.demo.moreSources', { n: result.citations.length - 1 })}</span>}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {state === 'refused' && (
          <div className="demo-bot">
            <PandaMascot mood="refused" size={48} />
            <div className="demo-answer demo-refusal">
              <strong>{t('landing.demo.refusedTitle')}</strong>
              <p>{t('landing.demo.refusedText')}</p>
            </div>
          </div>
        )}

        {state === 'login' && (
          <div className="demo-bot">
            <PandaMascot mood="encourage" size={56} />
            <div className="demo-answer demo-login">
              <strong>{t('landing.demo.loginTitle')}</strong>
              <p>{t('landing.demo.loginText')}</p>
              <div className="demo-login-actions">
                <Link to={loginUrl(`/assistant?q=${encodeURIComponent(asked)}`, 'daftar')} className="landing-btn primary">{t('common.register')}</Link>
                <Link to={loginUrl(`/assistant?q=${encodeURIComponent(asked)}`)} className="landing-btn outline">{t('landing.demo.haveAccount')}</Link>
              </div>
            </div>
          </div>
        )}

        {state === 'error' && (
          <div className="demo-bot">
            <PandaMascot mood="error" size={48} />
            <div className="demo-answer demo-error"><p>{result?.error}</p></div>
          </div>
        )}
      </div>

      {(state === 'answer' || state === 'refused' || state === 'login') && (
        <div className="demo-followup">
          <button type="button" className="demo-link" onClick={() => navigate(`/assistant?q=${encodeURIComponent(asked)}`)}>
            {t('landing.demo.continue')} <ArrowRight size={14} />
          </button>
          <button type="button" className="demo-link muted" onClick={() => { setState('idle'); setResult(null); inputRef.current?.focus(); }}>
            {t('landing.demo.another')}
          </button>
        </div>
      )}

      <form className="demo-input" onSubmit={onSubmit}>
        <label htmlFor="demo-question" className="sr-only">{t('landing.demo.inputLabel')}</label>
        <input
          id="demo-question"
          ref={inputRef}
          type="text"
          placeholder={t('landing.demo.placeholder')}
          value={question}
          maxLength={1000}
          onChange={e => setQuestion(e.target.value)}
          disabled={state === 'loading'}
        />
        <button type="submit" disabled={state === 'loading' || question.trim().length < 3} aria-label={t('landing.demo.send')}>
          <Send size={16} />
        </button>
      </form>
    </div>
  );
};

/* ---------------- Page ---------------- */

const Landing = () => {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('beranda');
  const [activeStep, setActiveStep] = useState(0);
  /* Header transparan selama foto beranda masih terlihat. */
  const [overHero, setOverHero] = useState(true);
  useEffect(() => {
    const onScroll = () => setOverHero(window.scrollY < (document.getElementById('beranda')?.offsetHeight || 600) - 90);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const revealRef = useReveal();
  const showcase = useShowcaseEvents();
  const [docs, setDocs] = useState([]);
  const [docsState, setDocsState] = useState('loading');
  /* FAQ is managed by admins (in Indonesian); null = use the built-in, translated list. */
  const [serverFaqs, setServerFaqs] = useState(null);

  useEffect(() => {
    api('/api/faq')
      .then(rows => { if (rows.length) setServerFaqs(rows.slice(0, 6).map(r => ({ q: r.question, a: r.answer }))); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    api('/api/documents/public')
      .then(rows => { setDocs(rows.map(mapDocument)); setDocsState('ready'); })
      .catch(() => setDocsState('error'));
  }, []);

  /* Scroll-spy: highlight the nav item for the section in view. Content is
     visible regardless; this only moves the highlight. */
  useEffect(() => {
    const sections = NAV.map(n => document.getElementById(n.id)).filter(Boolean);
    if (!('IntersectionObserver' in window) || sections.length === 0) return undefined;
    const observer = new IntersectionObserver(
      entries => entries.forEach(e => { if (e.isIntersecting) setActiveSection(e.target.id); }),
      { rootMargin: '-45% 0px -50% 0px' },
    );
    sections.forEach(s => observer.observe(s));
    return () => observer.disconnect();
  }, []);

  const go = (id) => (e) => {
    e.preventDefault();
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const onStepKey = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setActiveStep(s => (s + 1) % STEPS.length); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setActiveStep(s => (s - 1 + STEPS.length) % STEPS.length); }
  };

  /* Where "Mulai Bertanya" goes: straight in when signed in, otherwise
     registration first, then the dashboard. */
  const startPath = auth.isLoggedIn || !AUTH_CONFIG.studentLoginRequired
    ? (auth.isAdmin ? '/admin/dashboard' : '/dashboard')
    : loginUrl('/dashboard', 'daftar');

  const accountActions = auth.isLoggedIn ? (
    <Link to={auth.isAdmin ? '/admin/dashboard' : '/dashboard'} className="landing-btn primary">
      {auth.isAdmin ? t('landing.openAdmin') : `${t('landing.openPandu')}${auth.user?.name ? ` · ${auth.user.name.split(' ')[0]}` : ''}`}
    </Link>
  ) : (
    <>
      <Link to="/login" className="landing-btn outline">{t('common.login')}</Link>
      <Link to={loginUrl('/dashboard', 'daftar')} className="landing-btn primary">{t('common.register')}</Link>
    </>
  );

  const faqs = lang === 'id' && serverFaqs
    ? serverFaqs
    : FAQ_KEYS.map(k => ({ q: t(`${k}.q`), a: t(`${k}.a`) }));

  const step = STEPS[activeStep];
  const StepIcon = step.icon;

  return (
    <div className="landing-layout">
      <header className={`landing-header${overHero && !menuOpen ? ' is-over-hero' : ''}`}>
        <div className="landing-container header-inner">
          <a href="#beranda" className="landing-brand" onClick={go('beranda')}>
            <BrandMark size={38} />
            <span className="brand-text-stack">
              <span className="brand-title">Pandu</span>
              <span className="brand-subtitle">{t('landing.brandSubtitle')}</span>
            </span>
          </a>

          <nav className={`header-nav${menuOpen ? ' is-open' : ''}`} aria-label={t('landing.navLabel')}>
            {NAV.map(n => (
              <a
                key={n.id}
                href={`#${n.id}`}
                className={`nav-link${activeSection === n.id ? ' active' : ''}`}
                aria-current={activeSection === n.id ? 'true' : undefined}
                onClick={go(n.id)}
              >
                {t(n.label)}
              </a>
            ))}
            <div className="nav-mobile-actions">
              <LanguageSwitcher className="nav-mobile-lang" />
              <ThemeSwitcher />
              {accountActions}
            </div>
          </nav>

          <div className="landing-header-actions">
            <LanguageSwitcher compact />
            <ThemeSwitcher />
            {accountActions}
          </div>

          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? t('landing.menuClose') : t('landing.menuOpen')}
            onClick={() => setMenuOpen(o => !o)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      <main ref={revealRef}>
        <Hero3D events={showcase} onStart={() => navigate(startPath)}
                    onSecondary={() => document.getElementById('coba')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />

        <Statement />

        <PosterRail events={showcase} />

        <section id="coba" className="try-section" aria-labelledby="demo-heading">
          <div className="landing-container try-grid">
            <div>
              <p className="try-eyebrow">{t('landing.cine.demoEyebrow')}</p>
              <h2 id="demo-heading" className="try-title">{t('landing.cine.demoTitle')}</h2>
              <p className="try-text">{t('landing.hero.desc')}</p>
            </div>
            <div className="hero-visual-content">
              <LiveDemo />
            </div>
          </div>
        </section>

        <Features events={showcase} />

        <Numbers />

        <section id="cara-kerja" className="how-it-works-section" aria-labelledby="how-heading">
          <div className="landing-container">
            <div className="section-header-centered">
              <span className="section-eyebrow">{t('landing.how.eyebrow')}</span>
              <h2 id="how-heading" className="section-heading">{t('landing.how.heading')}</h2>
              <p className="section-subheading">{t('landing.how.sub')}</p>
            </div>

            <div className="steps-layout">
              <div className="steps-list" role="tablist" aria-label={t('landing.how.tablist')} onKeyDown={onStepKey}>
                {STEPS.map((s, i) => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      role="tab"
                      id={`step-tab-${i}`}
                      aria-selected={activeStep === i}
                      aria-controls="step-panel"
                      tabIndex={activeStep === i ? 0 : -1}
                      className={`step-tab${activeStep === i ? ' is-active' : ''}`}
                      onClick={() => setActiveStep(i)}
                    >
                      <span className="step-number tabular">{i + 1}</span>
                      <span className="step-tab-text">
                        <strong>{t(`${s.key}.title`)}</strong>
                        <span>{t(`${s.key}.short`)}</span>
                      </span>
                      <Icon size={18} className="step-tab-icon" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>

              <div className="step-panel" role="tabpanel" id="step-panel" aria-labelledby={`step-tab-${activeStep}`}>
                <span className="step-panel-icon"><StepIcon size={26} /></span>
                <span className="eyebrow">{t('landing.how.stepOf', { n: activeStep + 1, total: STEPS.length })}</span>
                <h3>{t(`${step.key}.title`)}</h3>
                <p>{t(`${step.key}.body`)}</p>
                <div className="step-panel-nav">
                  <button type="button" className="landing-btn outline" disabled={activeStep === 0} onClick={() => setActiveStep(s => s - 1)}>
                    {t('landing.how.prev')}
                  </button>
                  {activeStep < STEPS.length - 1 ? (
                    <button type="button" className="landing-btn primary" onClick={() => setActiveStep(s => s + 1)}>
                      {t('landing.how.next')} <ArrowRight size={15} />
                    </button>
                  ) : (
                    <a href="#beranda" className="landing-btn primary" onClick={go('beranda')}>
                      {t('landing.how.tryNow')} <ArrowRight size={15} />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="dokumen" className="docs-section" aria-labelledby="docs-heading">
          <div className="landing-container">
            <div className="section-header-centered">
              <span className="section-eyebrow">{t('landing.docs.eyebrow')}</span>
              <h2 id="docs-heading" className="section-heading">{t('landing.docs.heading')}</h2>
              <p className="section-subheading">{t('landing.docs.sub')}</p>
            </div>

            {docsState === 'loading' && <p className="docs-note">{t('landing.docs.loading')}</p>}
            {docsState === 'error' && <p className="docs-note">{t('landing.docs.error')}</p>}
            {docsState === 'ready' && docs.length === 0 && (
              <p className="docs-note">{t('landing.docs.empty')}</p>
            )}

            {docs.length > 0 && (
              <ul className="landing-docs">
                {docs.map(d => (
                  <li key={d.id}>
                    <Link to={`/document/${d.id}`} className="landing-doc">
                      <span className="landing-doc-icon"><FileText size={18} /></span>
                      <span className="landing-doc-text">
                        <strong>{d.name}</strong>
                        <span>{[d.category, d.version, d.pages ? t('landing.docs.pages', { n: d.pages }) : null].filter(Boolean).join(' · ')}</span>
                        <span className="landing-doc-validity">{d.validity}</span>
                      </span>
                      <ArrowRight size={16} className="landing-doc-arrow" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section id="faq" className="faq-section" aria-labelledby="faq-heading">
          <div className="landing-container faq-inner">
            <div className="section-header-centered">
              <span className="section-eyebrow">{t('landing.faq.eyebrow')}</span>
              <h2 id="faq-heading" className="section-heading">{t('landing.faq.heading')}</h2>
            </div>
            <div className="landing-faq-list">
              {faqs.map((f, i) => (
                <details key={f.q} className="landing-faq-item" open={i === 0}>
                  <summary>
                    <span>{f.q}</span>
                    <ChevronDown size={18} className="landing-faq-chevron" aria-hidden="true" />
                  </summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
            <p className="landing-faq-more"><Link to="/faq">{t('landing.faq.more')} <ArrowRight size={14} /></Link></p>
          </div>
        </section>

        <ClosingCta onStart={() => navigate(startPath)} />
      </main>

      <footer className="landing-footer">
        <div className="landing-container footer-content">
          <div className="footer-brand">
            <span className="footer-logo">Pandu</span>
            <span className="footer-sub">{t('landing.footer.sub')}</span>
          </div>
          <nav className="footer-links" aria-label={t('landing.footer.label')}>
            <Link to="/documents">{t('landing.footer.docs')}</Link>
            <Link to="/help">{t('landing.footer.help')}</Link>
            <Link to="/login?next=/admin/dashboard">{t('landing.footer.admin')}</Link>
            <Link to="/demo">{t('landing.footer.demo')}</Link>
            <Link to="/privasi">{t('landing.footer.privacy')}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
