import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import { useI18n } from '../../i18n';
import HeroCinema from './HeroCinema';
import { createScene, webglOk } from './gl3d';
import { infoHref, posterSrc } from './Showcase';
import './hero-3d.css';

/* Beranda 3D: menggulir = terbang menembus lorong spiral poster Info Kampus yang asli.
   Tiga babak teks berganti sesuai posisi gulir. Arahkan/ketuk poster untuk membukanya.
   Tanpa WebGL atau saat "kurangi gerakan" aktif: kembali ke beranda foto (HeroCinema). */

const FALLBACK = ['/hero/wisuda.webp', '/hero/seminar.webp', '/hero/malam.webp', '/hero/bersama.webp'];
const CHAPTERS = 3;

export default function Hero3D({ events, onStart, onSecondary }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [mode] = useState(() => {
    const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return !still && typeof window !== 'undefined' && webglOk() ? '3d' : 'flat';
  });
  const [failed, setFailed] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [hover, setHover] = useState(-1);
  const sectionRef = useRef(null);
  const canvasRef = useRef(null);
  const barRef = useRef(null);
  const sceneRef = useRef(null);

  /* Poster asli bila ada; sebelum data datang (atau kosong) pakai foto beranda. */
  const items = useMemo(() => {
    const real = events.map(e => ({ src: posterSrc(e), id: e.id, topic: e.topic, title: e.title })).filter(x => x.src);
    if (real.length >= 6) return real.slice(0, 24);
    return [...FALLBACK, ...FALLBACK, ...FALLBACK].map(src => ({ src }));
  }, [events]);

  useEffect(() => {
    if (mode !== '3d' || failed) return undefined;
    const canvas = canvasRef.current; const section = sectionRef.current;
    let scene;
    try { scene = createScene(canvas, items, { onLost: () => setFailed(true) }); } catch { setFailed(true); return undefined; }
    sceneRef.current = scene;

    let visible = true;
    const sync = () => (visible && !document.hidden ? scene.start() : scene.stop());
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); });
    io.observe(section);
    document.addEventListener('visibilitychange', sync);

    const onScroll = () => {
      const r = section.getBoundingClientRect();
      const span = Math.max(1, r.height - window.innerHeight);
      const p = Math.max(0, Math.min(1, -r.top / span));
      scene.setProgress(p);
      if (barRef.current) barRef.current.style.setProperty('--p', p.toFixed(4));
      setChapter(Math.min(CHAPTERS - 1, Math.floor(p * CHAPTERS * 0.999 + 0.0001)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    sync();
    return () => {
      io.disconnect(); document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll);
      scene.destroy(); sceneRef.current = null;
    };
  }, [mode, failed, items]);

  if (mode !== '3d' || failed) return <HeroCinema onStart={onStart} onSecondary={onSecondary} />;

  const local = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top, r];
  };
  const onMove = (e) => {
    const s = sceneRef.current; if (!s) return;
    const [x, y, r] = local(e);
    s.setPointer((x / r.width) * 2 - 1, (y / r.height) * 2 - 1);
    if (e.pointerType === 'touch') return;
    const i = s.pick(x, y);
    const hit = i >= 0 && items[i]?.id ? i : -1;
    s.setHover(hit); setHover(hit);
  };
  const onLeave = () => { sceneRef.current?.setHover(-1); sceneRef.current?.setPointer(0, 0); setHover(-1); };
  const onClick = (e) => {
    const s = sceneRef.current; if (!s) return;
    const [x, y] = local(e);
    /* Klik mouse: buka poster yang sedang disorot (yang dilihat pengguna); ketuk layar sentuh: uji titiknya. */
    const i = hover >= 0 ? hover : s.pick(x, y);
    if (i >= 0 && items[i]?.id) navigate(infoHref(`/info?id=${items[i].id}`));
  };
  const jump = (k) => {
    const sec = sectionRef.current; if (!sec) return;
    const span = sec.offsetHeight - window.innerHeight;
    window.scrollTo({ top: sec.offsetTop + (span * k) / (CHAPTERS - 1) + (k ? -2 : 0), behavior: 'smooth' });
  };
  const hov = hover >= 0 ? items[hover] : null;

  return (
    <section id="beranda" ref={sectionRef} className="h3d" aria-label={t('landing.h3d.aria')}>
      <div className="h3d-stage">
        <canvas ref={canvasRef} className={`h3d-canvas${hov ? ' is-pointer' : ''}`} role="img" aria-label={t('landing.h3d.canvas')}
                onPointerMove={onMove} onPointerLeave={onLeave} onClick={onClick} />
        <div className="h3d-vignette" aria-hidden="true" />

        <div className="h3d-copy">
          <div className={`h3d-ch${chapter === 0 ? ' is-on' : ''}`} aria-hidden={chapter !== 0}>
            <p className="cine-overline">{t('landing.cine.overline')}</p>
            <h1 className="h3d-title">{t('landing.cine.wisuda.title')}</h1>
            <p className="h3d-sub">{t('landing.cine.wisuda.sub')}</p>
          </div>
          <div className={`h3d-ch${chapter === 1 ? ' is-on' : ''}`} aria-hidden={chapter !== 1}>
            <p className="cine-overline">{t('landing.h3d.ch1.over')}</p>
            <h2 className="h3d-title">{t('landing.h3d.ch1.title')}</h2>
            <p className="h3d-sub">{t('landing.h3d.ch1.sub')}</p>
          </div>
          <div className={`h3d-ch${chapter === 2 ? ' is-on' : ''}`} aria-hidden={chapter !== 2}>
            <p className="cine-overline">{t('landing.h3d.ch2.over')}</p>
            <h2 className="h3d-title">{t('landing.h3d.ch2.title')}</h2>
            <p className="h3d-sub">{t('landing.h3d.ch2.sub')}</p>
          </div>
          <div className="h3d-cta">
            <button type="button" className="cine-btn is-gold" onClick={onStart}>
              <MessageSquare size={18} aria-hidden="true" /> {t('landing.hero.start')}
            </button>
            <button type="button" className="cine-btn is-ghost" onClick={onSecondary}>{t('landing.cine.secondary')}</button>
          </div>
        </div>

        <nav className="h3d-dots" aria-label={t('landing.h3d.chapters')}>
          {Array.from({ length: CHAPTERS }, (_, k) => (
            <button key={k} type="button" className={chapter === k ? 'is-on' : ''} aria-current={chapter === k ? 'step' : undefined}
                    aria-label={t('landing.h3d.chapter', { n: k + 1 })} onClick={() => jump(k)}>
              <span className="tabular">{String(k + 1).padStart(2, '0')}</span>
            </button>
          ))}
        </nav>

        <div className="h3d-bar" ref={barRef} aria-hidden="true"><span /></div>

        <div className={`h3d-hint${chapter > 0 ? ' is-off' : ''}`} aria-hidden="true">
          <span>{t('landing.h3d.scroll')}</span><i />
        </div>

        <div className={`h3d-peek${hov ? ' is-on' : ''}`} aria-hidden="true">
          {hov && (
            <>
              <span className="h3d-peek-topic">{t(`topic.${hov.topic}`)}</span>
              <strong>{hov.title}</strong>
              <span className="h3d-peek-open">{t('landing.h3d.open')} <ArrowUpRight size={14} /></span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
