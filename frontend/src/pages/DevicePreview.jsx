import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Smartphone, Tablet, Monitor, Laptop, RotateCw, RefreshCw, ExternalLink, LayoutGrid } from 'lucide-react';
import BrandMark from '../components/brand/BrandMark';
import LanguageSwitcher from '../components/i18n/LanguageSwitcher';
import { useI18n } from '../i18n';
import ThemeSwitcher from '../components/theme/ThemeSwitcher';
import './device-preview.css';

/* Mode demo: Pandu yang sungguhan berjalan di dalam bingkai beberapa perangkat
   sekaligus. Setiap bingkai adalah <iframe> ke aplikasi ini sendiri dengan
   ukuran layar perangkat itu, jadi semuanya bisa diklik, diketik, dan login
   seperti biasa (login di satu perangkat berlaku di semua, karena satu browser).

   Ukuran layar = ukuran CSS (titik) perangkat aslinya, dikurangi bilah status /
   bilah judul yang digambar di bingkai. */
const DEVICES = [
  { id: 'android', label: 'demo.device.android', note: 'demo.note.android', icon: Smartphone, kind: 'phone',
    screen: [412, 915], top: 28, bottom: 18, rotatable: true },
  { id: 'iphone', label: 'demo.device.iphone', note: 'demo.note.iphone', icon: Smartphone, kind: 'phone',
    screen: [393, 852], top: 47, bottom: 22, rotatable: true },
  { id: 'tablet', label: 'demo.device.tablet', note: 'demo.note.tablet', icon: Tablet, kind: 'tablet',
    screen: [820, 1180], top: 24, bottom: 0, rotatable: true },
  { id: 'windows', label: 'demo.device.windows', note: 'demo.note.windows', icon: Monitor, kind: 'windows',
    screen: [1366, 768], top: 32, bottom: 0 },
  { id: 'mac', label: 'demo.device.mac', note: 'demo.note.mac', icon: Laptop, kind: 'mac',
    screen: [1470, 920], top: 28, bottom: 0 },
];

const PAGES = [
  { path: '/', label: 'demo.page.home' },
  { path: '/login', label: 'demo.page.login' },
  { path: '/assistant', label: 'demo.page.chat' },
  { path: '/dashboard', label: 'demo.page.dashboard' },
  { path: '/riwayat', label: 'demo.page.history' },
  { path: '/admin/dashboard', label: 'demo.page.admin' },
];

/* Ketebalan bingkai di sekitar layar (px pada skala 100%). */
const BEZEL = { phone: 12, tablet: 18, windows: 14, mac: 14 };
const BASE_H = { windows: 18, mac: 18 };

const STORE_KEY = 'pandu_demo_prefs';
const loadPrefs = () => {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
};

function frameSize(d, landscape) {
  const [w, h] = landscape ? [d.screen[1], d.screen[0]] : d.screen;
  const b = BEZEL[d.kind];
  return { w: w + b * 2, h: h + b * 2 + (BASE_H[d.kind] || 0), screenW: w, screenH: h };
}

function StatusBar({ device, landscape }) {
  const time = device.id === 'iphone' ? '9:41' : '09.41';
  return (
    <div className={`dp-sbar is-${device.id}${landscape ? ' is-landscape' : ''}`} style={{ height: device.top }}>
      <span>{time}</span>
      <span className="dp-sbar-ico" aria-hidden="true">
        <svg viewBox="0 0 16 11"><path d="M1 9h2v2H1zM5 6h2v5H5zM9 3h2v8H9zM13 0h2v11h-2z" /></svg>
        <svg viewBox="0 0 22 11"><rect x="0.5" y="0.5" width="18" height="10" rx="2.5" fill="none" stroke="currentColor" />
          <rect x="2" y="2.5" width="12" height="6" rx="1" /><rect x="19.5" y="3.5" width="2" height="4" rx="1" /></svg>
      </span>
    </div>
  );
}

function TitleBar({ device, path }) {
  if (device.kind === 'mac') {
    return (
      <div className="dp-tbar is-mac" style={{ height: device.top }}>
        <span className="dp-lights" aria-hidden="true"><i /><i /><i /></span>
        <span className="dp-tbar-title"><img src="/favicon.png" alt="" /> Pandu</span>
      </div>
    );
  }
  return (
    <div className="dp-tbar is-windows" style={{ height: device.top }}>
      <span className="dp-tbar-title"><img src="/favicon.png" alt="" /> Pandu | {path}</span>
      <span className="dp-win-ctl" aria-hidden="true"><span>–</span><span>☐</span><span>✕</span></span>
    </div>
  );
}

function DeviceFrame({ device, path, scale, reloadKey }) {
  const { t } = useI18n();
  const label = t(device.label);
  const [landscape, setLandscape] = useState(false);
  const [nonce, setNonce] = useState(0);
  const { w, h, screenW, screenH } = frameSize(device, landscape);
  const appH = screenH - device.top - (landscape ? 0 : device.bottom);
  const src = path;

  return (
    <figure className="dp-device">
      <div className="dp-box" style={{ width: w * scale, height: h * scale }}>
        <div className={`dp-frame is-${device.kind} is-${device.id}`}
             style={{ width: w, height: h, transform: `scale(${scale})` }}>
          <div className="dp-screen" style={{ width: screenW, height: screenH }}>
            {device.kind === 'windows' || device.kind === 'mac'
              ? <TitleBar device={device} path={path} />
              : <StatusBar device={device} landscape={landscape} />}
            <iframe
              key={`${src}-${nonce}-${reloadKey}-${landscape}`}
              src={src}
              title={t('demo.frameTitle', { device: label })}
              style={{ width: screenW, height: appH }}
            />
            {device.bottom > 0 && !landscape && (
              <div className="dp-homebar" style={{ height: device.bottom }}><i /></div>
            )}
          </div>
          {(device.kind === 'windows' || device.kind === 'mac') && <div className="dp-base" />}
        </div>
      </div>
      <figcaption>
        <span className="dp-cap-text"><b>{label}</b>{t(device.note)} · {screenW}×{screenH}</span>
        <span className="dp-cap-actions">
          {device.rotatable && (
            <button type="button" onClick={() => setLandscape(v => !v)} title={t('demo.rotate')} aria-label={t('demo.rotateDevice', { device: label })}>
              <RotateCw size={15} />
            </button>
          )}
          <button type="button" onClick={() => setNonce(n => n + 1)} title={t('demo.reload')} aria-label={t('demo.reloadDevice', { device: label })}>
            <RefreshCw size={15} />
          </button>
          <a href={src} target="_blank" rel="noopener noreferrer" title={t('demo.newTab')} aria-label={t('demo.newTabDevice', { device: label })}>
            <ExternalLink size={15} />
          </a>
        </span>
      </figcaption>
    </figure>
  );
}

const DevicePreview = () => {
  const { t } = useI18n();
  const saved = useMemo(loadPrefs, []);
  const [selected, setSelected] = useState(saved.selected?.length ? saved.selected : DEVICES.map(d => d.id));
  const [path, setPath] = useState(saved.path || '/assistant');
  const [zoom, setZoom] = useState(saved.zoom || 'auto');
  const [reloadKey, setReloadKey] = useState(0);
  const [vh, setVh] = useState(() => window.innerHeight);
  const stageRef = useRef(null);
  const [stageW, setStageW] = useState(1200);

  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ selected, path, zoom })); } catch { /* ignore */ }
  }, [selected, path, zoom]);

  useEffect(() => {
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(([e]) => setStageW(e.contentRect.width));
    if (stageRef.current) ro.observe(stageRef.current);
    return () => { window.removeEventListener('resize', onResize); ro.disconnect(); };
  }, []);

  const shown = DEVICES.filter(d => selected.includes(d.id));
  /* Otomatis: perangkat tertinggi muat di layar, dan perangkat terlebar muat di lebar halaman.
     Semua bingkai memakai skala yang sama supaya ukurannya tetap sebanding. */
  const autoScale = useMemo(() => {
    if (!shown.length) return 1;
    const maxH = Math.max(...shown.map(d => frameSize(d, false).h));
    const maxW = Math.max(...shown.map(d => frameSize(d, false).w));
    return Math.max(0.2, Math.min(1, (vh - 200) / maxH, (stageW - 8) / maxW));
  }, [shown, vh, stageW]);
  const scale = zoom === 'auto' ? autoScale : Number(zoom);

  const toggle = (id) => setSelected(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const allOn = selected.length === DEVICES.length;

  return (
    <div className="dp-page">
      <header className="dp-toolbar">
        <Link to="/" className="dp-brand"><BrandMark size={28} /> <span>Pandu <small>{t('demo.badge')}</small></span></Link>

        <div className="dp-group" role="group" aria-label={t('demo.devicesLabel')}>
          <button type="button" className={`dp-chip${allOn ? ' is-on' : ''}`}
                  aria-pressed={allOn} onClick={() => setSelected(allOn ? [] : DEVICES.map(d => d.id))}>
            <LayoutGrid size={15} /> {t('demo.all')}
          </button>
          {DEVICES.map(d => {
            const Icon = d.icon;
            const on = selected.includes(d.id);
            return (
              <button key={d.id} type="button" className={`dp-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggle(d.id)}>
                <Icon size={15} /> {t(d.label)}
              </button>
            );
          })}
        </div>

        <div className="dp-controls">
          <label htmlFor="dp-page">{t('demo.pageLabel')}</label>
          <select id="dp-page" value={path} onChange={e => setPath(e.target.value)}>
            {PAGES.map(p => <option key={p.path} value={p.path}>{t(p.label)}</option>)}
          </select>
          <label htmlFor="dp-zoom">{t('demo.sizeLabel')}</label>
          <select id="dp-zoom" value={zoom} onChange={e => setZoom(e.target.value)}>
            <option value="auto">{t('demo.fit', { n: Math.round(autoScale * 100) })}</option>
            {[0.35, 0.5, 0.75, 1].map(z => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}
          </select>
          <button type="button" className="dp-reload" onClick={() => setReloadKey(k => k + 1)}>
            <RefreshCw size={15} /> {t('demo.reloadAll')}
          </button>
          <LanguageSwitcher compact />
          <ThemeSwitcher />
        </div>
      </header>

      <p className="dp-hint">
        {t('demo.hintBefore')} <b>{t('demo.reloadAll')}</b> {t('demo.hintAfter')}
      </p>

      <main className="dp-stage" ref={stageRef}>
        {shown.length === 0 && <p className="dp-empty">{t('demo.empty')}</p>}
        {shown.map(d => <DeviceFrame key={d.id} device={d} path={path} scale={scale} reloadKey={reloadKey} />)}
      </main>
    </div>
  );
};

export default DevicePreview;
