import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowLeft, ArrowUpRight, Bell, MessageSquare } from 'lucide-react';
import { api, auth, fileUrl, loginUrl } from '../../api/client';
import { AUTH_CONFIG } from '../../config/uploads';
import { useI18n } from '../../i18n';
import './showcase.css';

/* Bagian beranda yang "menjual": isi asli Info Kampus (poster resmi), fitur dengan visual nyata,
   angka, dan ajakan penutup berlatar foto. Semua teks lewat i18n, tanpa em dash. */

/* Akun sumber Info Kampus (seed/info_kampus/events.json). */
export const SOURCES = [
  'universitasnegeripadang_unp', 'kemahasiswaan_unp', 'bemftkmunp_', 'administrasipendidikanunp', 'dkvunp', 'genbi_unp',
  'bemvokasikmunp', 'uptpkk.unp', 'sapa_ukkunp', 'ipk.unp', 'pik_unp', 'infounp', 'seputar.unp', 'himapasvunp',
  'hmdap_unp', 'bpmfbskmunp', 'hmanimasiunp', 'official_hmdplbunp', 'senirupa_unp', 'ukpwi_fbsunp', 'engdept.unp',
  'infitechunp', 'pgsdunp.official', 'fpk_unp', 'perpustakaandanpenerbitanunp', 'himotoft_unp', 'hmdkh_fkunp',
  'hmdkepelatihan.fikunp',
];

const PRIORITY = ['beasiswa', 'lomba', 'karier', 'seminar', 'kkn', 'maba', 'akademik'];

/* Muncul halus saat digulir ke layar. Tanpa IntersectionObserver / kurangi gerakan: langsung tampil. */
export function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const io = !still && 'IntersectionObserver' in window
      ? new IntersectionObserver(entries => entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
      : null;
    const scan = () => root.querySelectorAll('.lx-reveal:not(.is-in):not([data-rv])').forEach(el => {
      el.setAttribute('data-rv', '');
      if (io) io.observe(el); else el.classList.add('is-in');
    });
    scan();
    /* Bagian yang datanya datang belakangan (rel poster) ikut dipantau. */
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    return () => { mo.disconnect(); io?.disconnect(); };
  }, []);
  return ref;
}

export const infoHref = (path) => (auth.isLoggedIn || !AUTH_CONFIG.studentLoginRequired ? path : loginUrl(path));
export const posterSrc = (e) => fileUrl(e.poster_thumb_url || e.poster_url);
const poster = posterSrc;

/* ---------- 1. Pernyataan + deretan akun sumber ---------- */
export function Statement() {
  const { t } = useI18n();
  const row = [...SOURCES, ...SOURCES];
  return (
    <section className="lx-statement" aria-labelledby="lx-stmt">
      <div className="landing-container">
        <p className="lx-eyebrow lx-reveal">{t('landing.lx.stmt.eyebrow')}</p>
        <h2 id="lx-stmt" className="lx-stmt-text lx-reveal">
          {t('landing.lx.stmt.a')} <em>{t('landing.lx.stmt.b')}</em> {t('landing.lx.stmt.c')}
        </h2>
      </div>
      <div className="lx-marquee lx-reveal" aria-label={t('landing.lx.stmt.sources')}>
        <p className="lx-marquee-label">{t('landing.lx.stmt.sources')}</p>
        <div className="lx-marquee-track">
          <ul className="lx-marquee-row">
            {row.map((s, k) => <li key={k} aria-hidden={k >= SOURCES.length}>@{s}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------- 2. Rel poster asli dari Info Kampus ---------- */
export function PosterRail({ events }) {
  const { t } = useI18n();
  const track = useRef(null);
  if (!events.length) return null;
  const scroll = (dir) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * Math.max(260, el.clientWidth * 0.8), behavior: 'smooth' });
  };
  return (
    <section className="lx-rail" aria-labelledby="lx-rail-title">
      <div className="landing-container lx-rail-head lx-reveal">
        <div>
          <p className="lx-eyebrow">{t('landing.lx.rail.eyebrow')}</p>
          <h2 id="lx-rail-title" className="lx-h2">{t('landing.lx.rail.title')}</h2>
        </div>
        <div className="lx-rail-ctrl">
          <button type="button" className="lx-round" onClick={() => scroll(-1)} aria-label={t('landing.lx.rail.prev')}><ArrowLeft size={18} /></button>
          <button type="button" className="lx-round" onClick={() => scroll(1)} aria-label={t('landing.lx.rail.next')}><ArrowRight size={18} /></button>
          <Link to={infoHref('/info')} className="lx-textlink">{t('landing.lx.rail.all')} <ArrowUpRight size={16} /></Link>
        </div>
      </div>
      <div className="lx-rail-track" ref={track} tabIndex={0} aria-label={t('landing.lx.rail.title')}>
        {events.slice(0, 12).map((e, k) => (
          <Link key={e.id} to={infoHref(`/info?id=${e.id}`)} className="lx-poster lx-reveal" style={{ '--d': `${Math.min(k, 5) * 70}ms` }}>
            <span className="lx-poster-img">
              <img src={poster(e)} alt="" loading="lazy" decoding="async" />
            </span>
            <span className="lx-poster-topic">{t(`topic.${e.topic}`)}</span>
            <span className="lx-poster-title">{e.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ---------- 3. Fitur dengan visual nyata ---------- */
export function Features({ events }) {
  const { t } = useI18n();
  const stack = events.slice(0, 3);
  const n1 = events[0]?.title || t('landing.lx.f2.sample1');
  const n2 = events[1]?.title || t('landing.lx.f2.sample2');
  const steps = ['s1', 's2', 's3', 's4'];
  return (
    <section className="lx-features" aria-label={t('landing.lx.features')}>
      <div className="landing-container">
        <article className="lx-feature">
          <div className="lx-feature-copy lx-reveal">
            <span className="lx-num">01</span>
            <h3 className="lx-h3">{t('landing.lx.f1.title')}</h3>
            <p className="lx-body">{t('landing.lx.f1.body')}</p>
            <ol className="lx-steps" aria-label={t('landing.lx.f1.stepsLabel')}>
              {steps.map((s, k) => (
                <li key={s} className={k === 1 ? 'is-now' : k < 1 ? 'is-done' : ''}><span>{t(`landing.lx.f1.${s}`)}</span></li>
              ))}
            </ol>
            <Link to={infoHref('/info')} className="lx-textlink">{t('landing.lx.f1.link')} <ArrowUpRight size={16} /></Link>
          </div>
          <div className="lx-feature-visual lx-stack lx-reveal" aria-hidden="true">
            {stack.length ? stack.map((e, k) => (
              <span key={e.id} className={`lx-stack-card is-${k}`}><img src={poster(e)} alt="" loading="lazy" decoding="async" /></span>
            )) : <span className="lx-stack-card is-0 is-empty" />}
          </div>
        </article>

        <article className="lx-feature is-flip">
          <div className="lx-feature-copy lx-reveal">
            <span className="lx-num">02</span>
            <h3 className="lx-h3">{t('landing.lx.f2.title')}</h3>
            <p className="lx-body">{t('landing.lx.f2.body')}</p>
          </div>
          <div className="lx-feature-visual lx-phone-wrap lx-reveal" aria-hidden="true">
            <div className="lx-phone">
              <div className="lx-phone-time tabular">07.00</div>
              <div className="lx-phone-date">{t('landing.lx.f2.date')}</div>
              <div className="lx-notif">
                <span className="lx-notif-icon"><Bell size={14} /></span>
                <span className="lx-notif-text"><strong>Pandu · {t('landing.lx.f2.today')}</strong><span>{n1}</span></span>
              </div>
              <div className="lx-notif is-2">
                <span className="lx-notif-icon"><Bell size={14} /></span>
                <span className="lx-notif-text"><strong>Pandu · {t('landing.lx.f2.tomorrow')}</strong><span>{n2}</span></span>
              </div>
              <div className="lx-notif is-3">
                <span className="lx-notif-icon"><MessageSquare size={14} /></span>
                <span className="lx-notif-text"><strong>Pandu · {t('landing.lx.f2.adminTitle')}</strong><span>{t('landing.lx.f2.admin')}</span></span>
              </div>
            </div>
          </div>
        </article>

        <article className="lx-feature">
          <div className="lx-feature-copy lx-reveal">
            <span className="lx-num">03</span>
            <h3 className="lx-h3">{t('landing.lx.f3.title')}</h3>
            <p className="lx-body">{t('landing.lx.f3.body')}</p>
          </div>
          <div className="lx-feature-visual lx-reveal" aria-hidden="true">
            <div className="lx-answer">
              <p className="lx-answer-q"><MessageSquare size={14} /> {t('landing.sample1')}</p>
              <p className="lx-answer-a">{t('landing.lx.f3.answer')}</p>
              <div className="lx-answer-src">
                <span className="lx-answer-doc">{t('landing.lx.f3.doc')}</span>
                <span className="lx-answer-page tabular">{t('landing.lx.f3.page')}</span>
              </div>
              <p className="lx-answer-quote">{t('landing.lx.f3.quote')}</p>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}

/* ---------- 4. Angka ---------- */
function Count({ to, suffix = '' }) {
  const ref = useRef(null);
  const [v, setV] = useState(to);
  useEffect(() => {
    const el = ref.current;
    const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el || still || !('IntersectionObserver' in window)) return undefined;
    setV(0);
    let raf;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 1400);
        setV(Math.round(to * (1 - (1 - p) ** 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref} className="tabular">{v}{suffix}</span>;
}

export function Numbers() {
  const { t } = useI18n();
  const items = [
    { n: 318, s: '', k: 'n1' },
    { n: 30, s: '', k: 'n2' },
    { n: 3, s: '', k: 'n3' },
    { n: 2, s: '', k: 'n4' },
  ];
  return (
    <section className="lx-numbers" aria-labelledby="lx-num-title">
      <div className="landing-container">
        <p className="lx-eyebrow is-light lx-reveal">{t('landing.lx.num.eyebrow')}</p>
        <h2 id="lx-num-title" className="lx-h2 is-light lx-reveal">{t('landing.lx.num.title')}</h2>
        <dl className="lx-num-grid">
          {items.map((it, k) => (
            <div key={it.k} className="lx-num-item lx-reveal" style={{ '--d': `${k * 90}ms` }}>
              <dt><Count to={it.n} suffix={it.s} /></dt>
              <dd>{t(`landing.lx.num.${it.k}`)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ---------- 5. Penutup berlatar foto ---------- */
export function ClosingCta({ onStart }) {
  const { t } = useI18n();
  return (
    <section className="lx-close" aria-labelledby="lx-close-title">
      <img className="lx-close-bg" src="/hero/malam.webp" alt="" loading="lazy" decoding="async" />
      <div className="lx-close-shade" />
      <div className="landing-container lx-close-inner lx-reveal">
        <p className="lx-eyebrow is-light">{t('landing.lx.close.eyebrow')}</p>
        <h2 id="lx-close-title" className="lx-close-title">{t('landing.lx.close.title')}</h2>
        <p className="lx-close-text">{t('landing.lx.close.text')}</p>
        <div className="lx-close-cta">
          <button type="button" className="cine-btn is-gold" onClick={onStart}>
            <MessageSquare size={18} aria-hidden="true" /> {t('landing.hero.start')}
          </button>
          <Link to={infoHref('/info')} className="cine-btn is-ghost">{t('landing.lx.close.info')}</Link>
        </div>
      </div>
    </section>
  );
}

/* Ambil info terbaru yang berposter, dahulukan yang masih bisa diikuti (bukan pengumuman hasil). */
export function useShowcaseEvents() {
  const [events, setEvents] = useState([]);
  useEffect(() => {
    api('/api/events/latest?limit=80')
      .then(rows => {
        const withPoster = (rows || []).filter(e => poster(e) && e.topic !== 'berita');
        const rank = e => (e.stage === 'hasil' ? 10 : 0) + (PRIORITY.indexOf(e.topic) < 0 ? 9 : PRIORITY.indexOf(e.topic) / 10);
        const open = withPoster.filter(e => e.stage !== 'hasil');
        const picked = [];
        const seen = new Set();
        /* Selang-seling topik supaya rel tidak penuh satu jenis saja. */
        for (let round = 0; picked.length < 24 && round < 6; round += 1) {
          for (const tp of PRIORITY) {
            const e = open.find(x => x.topic === tp && !seen.has(x.id));
            if (e && picked.length < 24) { picked.push(e); seen.add(e.id); }
          }
        }
        withPoster.sort((a, b) => rank(a) - rank(b)).forEach(e => { if (picked.length < 24 && !seen.has(e.id)) { picked.push(e); seen.add(e.id); } });
        setEvents(picked);
      })
      .catch(() => setEvents([]));
  }, []);
  return events;
}
