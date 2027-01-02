import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MessageSquare } from 'lucide-react';
import { useI18n } from '../../i18n';
import './hero-cinema.css';

/* Beranda gaya sinematik: foto kampus layar penuh yang berganti perlahan, judul serif singkat,
   dan deretan cuplikan di bawah (klik untuk berpindah). Foto dari unggahan resmi akun UNP (Info Kampus).
   Menghormati "kurangi gerakan": tanpa zoom, tanpa berganti otomatis. */
const SLIDES = [
  { id: 'wisuda', img: '/hero/wisuda.webp', thumb: '/hero/wisuda-t.webp', pos: '50% 60%' },
  { id: 'seminar', img: '/hero/seminar.webp', thumb: '/hero/seminar-t.webp', pos: '55% 55%' },
  { id: 'malam', img: '/hero/malam.webp', thumb: '/hero/malam-t.webp', pos: '50% 70%' },
  { id: 'bersama', img: '/hero/bersama.webp', thumb: '/hero/bersama-t.webp', pos: '50% 62%' },
];
const DURATION = 7000;

export default function HeroCinema({ onStart, onSecondary }) {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useRef(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const go = useCallback((n) => setI((n + SLIDES.length) % SLIDES.length), []);

  useEffect(() => {
    if (paused || reduce.current) return undefined;
    const id = setTimeout(() => go(i + 1), DURATION);
    return () => clearTimeout(id);
  }, [i, paused, go]);

  // Muat foto berikutnya lebih dulu supaya pergantian mulus.
  useEffect(() => { const img = new Image(); img.src = SLIDES[(i + 1) % SLIDES.length].img; }, [i]);

  const onKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };

  return (
    <section id="beranda" className={`cine${reduce.current ? ' is-still' : ''}`} aria-roledescription="carousel"
             aria-label={t('landing.cine.aria')} onKeyDown={onKey}>
      <div className="cine-slides" aria-hidden="true">
        {SLIDES.map((s, k) => (
          <div key={s.id} className={`cine-slide${k === i ? ' is-on' : ''}`}>
            <img src={s.img} alt="" style={{ objectPosition: s.pos }} loading={k === 0 ? 'eager' : 'lazy'}
                 fetchpriority={k === 0 ? 'high' : undefined} decoding="async" />
          </div>
        ))}
        <div className="cine-shade" />
      </div>

      <div className="cine-content">
        <p className="cine-overline">{t('landing.cine.overline')}</p>
        <div className="cine-titles" aria-live="polite">
          {SLIDES.map((s, k) => (
            <div key={s.id} className={`cine-copy${k === i ? ' is-on' : ''}`} aria-hidden={k !== i}>
              <h1 className="cine-title">{t(`landing.cine.${s.id}.title`)}</h1>
              <p className="cine-sub">{t(`landing.cine.${s.id}.sub`)}</p>
            </div>
          ))}
        </div>
        <div className="cine-cta">
          <button type="button" className="cine-btn is-gold" onClick={onStart}>
            <MessageSquare size={18} aria-hidden="true" /> {t('landing.hero.start')}
          </button>
          <button type="button" className="cine-btn is-ghost" onClick={onSecondary}>{t('landing.cine.secondary')}</button>
        </div>
      </div>

      <button type="button" className="cine-arrow is-prev" onClick={() => go(i - 1)} aria-label={t('landing.cine.prev')}>
        <ChevronLeft size={22} />
      </button>
      <button type="button" className="cine-arrow is-next" onClick={() => go(i + 1)} aria-label={t('landing.cine.next')}>
        <ChevronRight size={22} />
      </button>

      {/* Berhenti sejenak hanya saat cuplikan disorot/difokus (bukan seluruh foto, yang hampir selalu di bawah kursor). */}
      <div className="cine-thumbs" role="tablist" aria-label={t('landing.cine.thumbs')}
           onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
           onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
        {SLIDES.map((s, k) => (
          <button key={s.id} type="button" role="tab" aria-selected={k === i} className={`cine-thumb${k === i ? ' is-on' : ''}`}
                  onClick={() => go(k)}>
            <img src={s.thumb} alt="" loading="lazy" decoding="async" />
            <span className="cine-thumb-label">{t(`landing.cine.${s.id}.thumb`)}</span>
            <span className="cine-thumb-bar" aria-hidden="true">
              <span key={`${i}-${paused}`} className={k === i && !paused && !reduce.current ? 'is-running' : ''}
                    style={{ animationDuration: `${DURATION}ms` }} />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
