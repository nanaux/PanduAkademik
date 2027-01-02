import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  GraduationCap,
  ShieldCheck,
  Smartphone,
  Compass,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Globe,
  Info,
  Eye,
  EyeOff
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import { api, auth } from '../api/client';
import { AUTH_CONFIG } from '../config/uploads';
import './login.css';
import './login-polish.css';
import BrandMark from '../components/brand/BrandMark';
import LanguageSwitcher from '../components/i18n/LanguageSwitcher';
import ThemeSwitcher from '../components/theme/ThemeSwitcher';
import { useI18n } from '../i18n';
import { LOGIN_COPY } from './login-copy';

// Maskot Panda resmi Pandu (Autentik, ramah, non-AI)
import pandaHello from '../assets/mascot/panda-hello.webp';
import pandaHello2x from '../assets/mascot/panda-hello@2x.webp';
import pandaThinking from '../assets/mascot/panda-thinking.webp';
import pandaThinking2x from '../assets/mascot/panda-thinking@2x.webp';
import pandaSemangat from '../assets/mascot/panda-semangat.webp';
import pandaSemangat2x from '../assets/mascot/panda-semangat@2x.webp';
import pandaReading from '../assets/mascot/panda-reading.webp';
import pandaReading2x from '../assets/mascot/panda-reading@2x.webp';

/* Logo UNP opsional: simpan file di src/assets/unp-logo.png (atau .webp/.svg/.jpg), otomatis tampil. */
const unpLogo = Object.values(
  import.meta.glob('../assets/unp-logo.{png,webp,svg,jpg}', { eager: true, import: 'default' })
)[0];

const SLIDE_MS = 6500;

/* Penilaian kekuatan kata sandi sederhana (0-4) untuk meter di form daftar. */
const pwScore = (v) => {
  let n = 0;
  if (v.length >= 8) n++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) n++;
  if (/\d/.test(v)) n++;
  if (/[^A-Za-z0-9]/.test(v) || v.length >= 12) n++;
  return v ? Math.max(n, 1) : 0;
};
const PW_LABEL = {
  id: ['', 'Lemah', 'Cukup', 'Baik', 'Kuat'],
  en: ['', 'Weak', 'Fair', 'Good', 'Strong'],
  zh: ['', '弱', '一般', '良好', '强'],
};

/* Only same-site paths are accepted as a return target. */
const safeNext = (value) => (value && value.startsWith('/') && !value.startsWith('//') ? value : null);

const SLIDES = [
  {
    stepNumber: '01',
    stepTotal: '04',
    category: 'Tentang Pandu',
    title: 'Kenali Pandu',
    desc: 'Pandu merupakan asisten informasi kampus yang membantu mahasiswa memperoleh informasi akademik, kegiatan, dan berbagai layanan Universitas Negeri Padang.',
    mascot: pandaHello,
    mascot2x: pandaHello2x,
    mascotAlt: 'Maskot Pandu menyapa ramah',
  },
  {
    stepNumber: '02',
    stepTotal: '04',
    category: 'Pusat Informasi',
    title: 'Cari Informasi',
    desc: 'Cari informasi seputar akademik, kalender akademik, KKN, wisuda, lomba, dan berbagai informasi penting lainnya.',
    mascot: pandaThinking,
    mascot2x: pandaThinking2x,
    mascotAlt: 'Maskot Pandu mencari informasi',
  },
  {
    stepNumber: '03',
    stepTotal: '04',
    category: 'Asisten Cerdas',
    title: 'Asisten Pandu',
    desc: 'Gunakan asisten Pandu untuk mengajukan pertanyaan dan menemukan informasi kampus dengan lebih praktis.',
    mascot: pandaSemangat,
    mascot2x: pandaSemangat2x,
    mascotAlt: 'Maskot Pandu bersemangat membantu',
  },
  {
    stepNumber: '04',
    stepTotal: '04',
    category: 'Registri Dokumen',
    title: 'Dokumen Akademik',
    desc: 'Temukan berbagai dokumen, panduan, dan informasi resmi yang tersedia di dalam sistem Pandu.',
    mascot: pandaReading,
    mascot2x: pandaReading2x,
    mascotAlt: 'Maskot Pandu membaca dokumen resmi',
  },
];

const Login = () => {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const c = LOGIN_COPY[lang] || LOGIN_COPY.id;
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [mode, setMode] = useState(params.get('mode') === 'daftar' ? 'daftar' : 'masuk');
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Slider state
  const [currentSlide, setCurrentSlide] = useState(0);
  const [dragStartX, setDragStartX] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const [paused, setPaused] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [capsOn, setCapsOn] = useState(false);

  // Geser otomatis; berhenti saat kursor di atas kartu atau sedang digeser
  useEffect(() => {
    if (paused || isDragging) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = setTimeout(() => setCurrentSlide((c) => (c + 1) % SLIDES.length), SLIDE_MS);
    return () => clearTimeout(id);
  }, [currentSlide, paused, isDragging]);

  // Modals state
  const [showMobileGuide, setShowMobileGuide] = useState(false);
  const [showPhilosophy, setShowPhilosophy] = useState(false);

  const domains = AUTH_CONFIG.allowedEmailDomains;
  const setField = k => e => setForm({ ...form, [k]: e.target.value });

  const goAfterLogin = (user) => {
    if (user.role === 'admin' || user.role?.startsWith('admin_') || user.role === 'super_admin') {
      navigate(next?.startsWith('/admin') ? next : '/admin/dashboard', { replace: true });
    } else {
      navigate(next && !next.startsWith('/admin') ? next : '/dashboard', { replace: true });
    }
  };

  if (auth.isLoggedIn) {
    return <Navigate to={auth.isAdmin ? '/admin/dashboard' : (next || '/dashboard')} replace />;
  }

  const submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    const email = form.email.trim();
    if (mode === 'daftar') {
      if (form.name.trim().length < 2) { setError(t('login.errName')); return; }
      if (form.password.length < 8) { setError(t('login.errPassword')); return; }
      if (form.password !== form.confirm) { setError(t('login.errConfirm')); return; }
    }
    setLoading(true);
    try {
      const res = mode === 'daftar'
        ? await api('/api/auth/register', { method: 'POST', body: { name: form.name.trim(), email, password: form.password } })
        : await api('/api/auth/login', { method: 'POST', body: { email, password: form.password } });
      auth.set(res.access_token, res.user);
      goAfterLogin(res.user);
    } catch (err) {
      const unreachable = err instanceof TypeError || /^Error 5\d\d$/.test(err.message);
      setError(unreachable ? t('login.errServer') : err.message);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (m) => { setMode(m); setError(''); };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev > 0 ? prev - 1 : SLIDES.length - 1));
  };

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev < SLIDES.length - 1 ? prev + 1 : 0));
  };

  // Mouse Drag / Touch Swipe handlers for the slider
  const handleTouchStart = (e) => {
    setDragStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e) => {
    if (dragStartX === null) return;
    const diff = e.changedTouches[0].clientX - dragStartX;
    if (diff > 50) prevSlide();
    else if (diff < -50) nextSlide();
    setDragStartX(null);
  };

  const handleMouseDown = (e) => {
    setDragStartX(e.clientX);
    setIsDragging(true);
  };

  const handleMouseMove = (e) => {
    if (!isDragging || dragStartX === null) return;
    const diff = e.clientX - dragStartX;
    if (diff > 60) {
      prevSlide();
      setIsDragging(false);
      setDragStartX(null);
    } else if (diff < -60) {
      nextSlide();
      setIsDragging(false);
      setDragStartX(null);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setDragStartX(null);
  };

  const focusLoginForm = () => {
    const el = document.getElementById('email');
    if (el) el.focus();
  };

  const current = { ...SLIDES[currentSlide], ...c.slides[currentSlide] };

  return (
    <div className="login-split-page">
      {/* Top right language & theme bar */}
      <div className="login-top-controls">
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>

      <div className="login-split-container">
        {/* ========================================================= */}
        {/* PANEL KIRI (50%): Area Pengenalan, Slider Maskot & Filosofi */}
        {/* ========================================================= */}
        <div className="login-left-panel">
          {/* Subtle background ambient mesh */}
          <div className="panel-ambient-glow" aria-hidden="true" />

          {/* Top Info Banner */}
          <div className="login-left-header">
            <div className="unp-identity-pill">
              {unpLogo ? <img src={unpLogo} alt="Logo Universitas Negeri Padang" className="unp-pill-logo" /> : <Globe size={13} />}
              <span>{c.pillName}</span>
              <span className="unp-pill-divider">·</span>
              <span className="unp-pill-sub">{c.pillSub}</span>
            </div>
          </div>

          {/* Intro Headline */}
          <div className="login-intro-section">
            <h1 className="login-intro-title">{c.title}</h1>
            <p className="login-intro-desc">{c.desc}</p>
          </div>

          {/* Interactive Step Slider with Authentic Mascot */}
          <div
            className={`login-slider-box ${isDragging ? 'is-dragging' : ''} ${paused ? 'is-paused' : ''}`}
            onMouseEnter={() => setPaused(true)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => { handleMouseUp(); setPaused(false); }}
            title={c.dragHint}
          >
            {/* Top Bar: Kategori & Indikator 01 / 04 */}
            <div className="slider-meta-header">
              <span className="slider-category-badge">{current.category}</span>
              <span className="slider-step-counter">
                <strong>{current.stepNumber}</strong> / {current.stepTotal}
              </span>
            </div>

            {/* Segmented Progress Track */}
            <div className="slider-segmented-progress">
              {SLIDES.map((_, idx) => (
                <div
                  key={idx}
                  className={`progress-segment ${idx === currentSlide ? 'active' : idx < currentSlide ? 'completed' : ''}`}
                  onClick={() => setCurrentSlide(idx)}
                  role="button"
                  aria-label={c.slides[idx].title}
                >
                  {idx === currentSlide && <span className="progress-fill" style={{ animationDuration: `${SLIDE_MS}ms` }} />}
                </div>
              ))}
            </div>

            {/* Active Slide Body: Mascot Asli + Konten */}
            <div className="slider-card-body" key={current.stepNumber}>
              <div className="slider-mascot-frame">
                <img
                  src={current.mascot}
                  srcSet={`${current.mascot2x} 2x`}
                  alt={current.mascotAlt}
                  className="slider-mascot-img"
                  width={68}
                  height={68}
                  draggable={false}
                />
              </div>
              <div className="slider-text-content">
                <h3 className="slider-item-title">{current.title}</h3>
                <p className="slider-item-desc">{current.desc}</p>
              </div>
            </div>

            {/* Controls & Navigation Row */}
            <div className="slider-actions-row">
              <div className="slider-nav-group">
                <button
                  type="button"
                  className="slider-nav-circle"
                  onClick={prevSlide}
                  title={c.prev}
                  aria-label={c.prev}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  className="slider-nav-circle"
                  onClick={nextSlide}
                  title={c.next}
                  aria-label={c.next}
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="slider-fast-action">
                {currentSlide < SLIDES.length - 1 ? (
                  <button
                    type="button"
                    className="slider-text-btn"
                    onClick={() => setCurrentSlide(SLIDES.length - 1)}
                  >
                    {c.skip}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="slider-start-btn"
                    onClick={focusLoginForm}
                  >
                    <span>{c.start}</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Action Buttons (Petunjuk HP & Filosofi) */}
          <div className="login-bottom-actions">
            <button
              type="button"
              className="split-action-btn mobile-guide-btn"
              onClick={() => setShowMobileGuide(true)}
            >
              <div className="btn-icon-wrap phone-icon">
                <Smartphone size={16} />
              </div>
              <div className="btn-text-wrap">
                <span className="btn-main-label">{c.mobileBtn}</span>
                <span className="btn-sub-label">{c.mobileBtnSub}</span>
              </div>
            </button>

            <button
              type="button"
              className="split-action-btn philosophy-btn"
              onClick={() => setShowPhilosophy(true)}
            >
              <div className="btn-icon-wrap philo-icon">
                <Compass size={16} />
              </div>
              <div className="btn-text-wrap">
                <span className="btn-main-label">{c.philoBtn}</span>
                <span className="btn-sub-label">{c.philoBtnSub}</span>
              </div>
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* PANEL KANAN (50%): Area Login & Pendaftaran Mahasiswa */}
        {/* ========================================================= */}
        <div className="login-right-panel">
          <div className="login-form-wrapper">
            {/* Brand Header */}
            <div className="login-brand-header">
              <Link to="/" className="login-brand-link" aria-label={t('login.backHome')}>
                <BrandMark size={44} />
                <span className="login-brand-name">Pandu</span>
              </Link>
              <p className="login-brand-desc">{t('login.subtitle')}</p>
            </div>

            {/* Segmented Auth Tabs */}
            <div className="login-segmented-tabs" role="tablist" aria-label={t('login.tabsLabel')}>
              <span className="tab-indicator" data-pos={mode} aria-hidden="true" />
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'masuk'}
                className={`segmented-tab ${mode === 'masuk' ? 'is-active' : ''}`}
                onClick={() => switchMode('masuk')}
              >
                {t('login.tabLogin')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'daftar'}
                className={`segmented-tab ${mode === 'daftar' ? 'is-active' : ''}`}
                onClick={() => switchMode('daftar')}
              >
                {t('login.tabRegister')}
              </button>
            </div>

            {/* Form Autentikasi */}
            <form onSubmit={submit} className="login-form-content" noValidate>
              {mode === 'daftar' && (
                <div className="auth-field-group">
                  <label htmlFor="name">{t('login.name')}</label>
                  <input
                    id="name"
                    className="auth-text-input"
                    autoComplete="name"
                    value={form.name}
                    onChange={setField('name')}
                    placeholder={t('login.namePlaceholder')}
                  />
                </div>
              )}

              <div className="auth-field-group">
                <label htmlFor="email">{t('login.email')}</label>
                <input
                  id="email"
                  type="email"
                  className="auth-text-input"
                  autoComplete="email"
                  value={form.email}
                  onChange={setField('email')}
                  placeholder={domains.length ? t('login.emailPlaceholderDomain', { domain: domains[0] }) : t('login.emailPlaceholder')}
                  required
                />
                {mode === 'daftar' && (
                  <span className="auth-field-hint">
                    {domains.length
                      ? t('login.domainOnly', { domains: domains.map(d => `@${d}`).join(t('login.domainJoin')) })
                      : t('login.anyEmail')}
                  </span>
                )}
              </div>

              <div className="auth-field-group">
                <label htmlFor="password">{t('login.password')}</label>
                <div className="pw-wrap">
                  <input
                    id="password"
                    type={showPw ? 'text' : 'password'}
                    className="auth-text-input"
                    autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'}
                    value={form.password}
                    onChange={setField('password')}
                    onKeyUp={(e) => setCapsOn(e.getModifierState?.('CapsLock') || false)}
                    onBlur={() => setCapsOn(false)}
                    placeholder={mode === 'daftar' ? t('login.passwordNew') : t('login.passwordCurrent')}
                    required
                  />
                  <button
                    type="button"
                    className="pw-toggle"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-pressed={showPw}
                    tabIndex={-1}
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {capsOn && <span className="auth-field-hint caps-hint">Caps Lock aktif</span>}
                {mode === 'daftar' && form.password && (
                  <div className="pw-meter" data-level={pwScore(form.password)} aria-live="polite">
                    <span className="pw-bars"><i /><i /><i /><i /></span>
                    <span className="pw-label">{(PW_LABEL[lang] || PW_LABEL.id)[pwScore(form.password)]}</span>
                  </div>
                )}
              </div>

              {mode === 'daftar' && (
                <div className="auth-field-group">
                  <label htmlFor="confirm">{t('login.confirm')}</label>
                  <input
                    id="confirm"
                    type="password"
                    className="auth-text-input"
                    autoComplete="new-password"
                    value={form.confirm}
                    onChange={setField('confirm')}
                  />
                </div>
              )}

              {error && (
                <div className="auth-error-box" role="alert">
                  <AlertCircle size={15} />
                  <span>{error}</span>
                </div>
              )}

              <div className="auth-submit-row">
                <Button size="lg" fullWidth type="submit" disabled={loading}>
                  {loading ? t('login.processing') : mode === 'daftar' ? t('login.submitRegister') : t('login.submitLogin')}
                </Button>
              </div>

              {/* Info Hak Akses Sivitas */}
              <div className="auth-roles-card">
                <div className="auth-role-line">
                  <GraduationCap size={15} className="role-cap-icon" />
                  <span><strong>{t('login.roleStudent')}</strong>: {t('login.roleStudentText')}</span>
                </div>
                <div className="auth-role-line">
                  <ShieldCheck size={15} className="role-shield-icon" />
                  <span><strong>{t('login.roleAdmin')}</strong>: {t('login.roleAdminText')}</span>
                </div>
              </div>
            </form>

            {/* Back to Home Link */}
            <div className="login-bottom-home">
              <Link to="/" className="home-link-pill">
                <ArrowLeft size={14} />
                <span>{t('login.backButton')}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Modal 1: Petunjuk Akses di HP */}
      {showMobileGuide && (
        <div className="login-modal-overlay" onClick={() => setShowMobileGuide(false)}>
          <div className="login-modal-card modal-mobile-guide" onClick={e => e.stopPropagation()}>
            <div className="login-modal-header">
              <div className="modal-title-wrap">
                <Smartphone size={20} color="#10b981" />
                <h3>{c.mobile.title}</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowMobileGuide(false)} aria-label={c.close}>
                <X size={18} />
              </button>
            </div>

            <div className="login-modal-body">
              <div className="mobile-guide-layout">
                <div className="phone-mockup-wrapper" aria-hidden="true">
                  <div className="phone-mockup-frame">
                    <div className="phone-notch" />
                    <div className="phone-screen-content">
                      <div className="phone-screen-header">
                        <div className="phone-screen-logo">
                          <BrandMark size={20} />
                          <span>Pandu</span>
                        </div>
                        <div className="phone-status-dot" />
                      </div>
                      <div className="phone-search-bar">
                        <Search size={11} />
                        <span>{c.mobile.searchHint}</span>
                      </div>
                      <div className="phone-card-snippet">
                        <span className="phone-snippet-tag">{c.mobile.snippetTag}</span>
                        <p>{c.mobile.snippet}</p>
                      </div>
                      <div className="phone-quick-pills">
                        {c.mobile.pills.map((x) => <span key={x}>{x}</span>)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mobile-steps-column">
                  <p className="mobile-intro-text">{c.mobile.intro}</p>
                  <ol className="smart-step-list">
                    {c.mobile.steps.map(([strong, rest], i) => (
                      <li className="smart-step-item" key={i}>
                        <span className="smart-step-num">{i + 1}</span>
                        <div className="smart-step-content"><strong>{strong}</strong>{rest}</div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>

            <div className="login-modal-footer">
              <button type="button" className="admin-btn-primary" onClick={() => setShowMobileGuide(false)}>
                {c.mobile.ok}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Filosofi Pandu */}
      {showPhilosophy && (
        <div className="login-modal-overlay" onClick={() => setShowPhilosophy(false)}>
          <div className="login-modal-card modal-philosophy" onClick={e => e.stopPropagation()}>
            <div className="login-modal-header">
              <div className="modal-title-wrap">
                <Compass size={20} color="#f59e0b" />
                <div>
                  <h3 style={{ margin: 0 }}>{c.philo.title}</h3>
                  <span className="modal-tagline">{c.philo.tagline}</span>
                </div>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowPhilosophy(false)} aria-label={c.close}>
                <X size={18} />
              </button>
            </div>

            <div className="login-modal-body">
              <div className="philo-section-box">
                <div className="philo-section-title">
                  <Compass size={16} color="#38bdf8" />
                  <span>{c.philo.s1}</span>
                </div>
                <p className="philo-main-text">
                  {c.philo.s1Text[0]}<strong>{c.philo.s1Text[1]}</strong>{c.philo.s1Text[2]}<em>{c.philo.s1Text[3]}</em>{c.philo.s1Text[4]}
                </p>
              </div>

              <div className="philo-identity-row">
                <div className="philo-section-title" style={{ marginBottom: '4px' }}>
                  <BrandMark size={20} />
                  <span>{c.philo.s2}</span>
                </div>
                <div className="philo-brand-emblem">
                  <BrandMark size={52} />
                  <div className="philo-brand-text">
                    <strong>{c.philo.emblem}</strong>
                    <span>{c.philo.emblemSub}</span>
                  </div>
                </div>
                <div className="philo-traits-grid">
                  <div className="philo-trait-item">
                    <CheckCircle2 size={15} color="#38bdf8" />
                    <div><strong>{c.philo.trait1[0]}</strong>{c.philo.trait1[1]}</div>
                  </div>
                  <div className="philo-trait-item">
                    <CheckCircle2 size={15} color="#fbbf24" />
                    <div><strong>{c.philo.trait2[0]}</strong>{c.philo.trait2[1]}</div>
                  </div>
                </div>
              </div>

              <div className="philo-section-box">
                <div className="philo-section-title">
                  <Info size={16} color="#38bdf8" />
                  <span>{c.philo.s3}</span>
                </div>
                <p className="philo-main-text">
                  {c.philo.s3Text[0]}<em>{c.philo.s3Text[1]}</em>{c.philo.s3Text[2]}
                </p>
              </div>

              <div className="philo-conclusion-box">
                <p className="philo-closing-line">{c.philo.closing}</p>
                <p className="philo-subclosing-line">{c.philo.subclosing}</p>
              </div>
            </div>

            <div className="login-modal-footer">
              <button type="button" className="admin-btn-primary" onClick={() => setShowPhilosophy(false)}>
                {c.philo.ok}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
