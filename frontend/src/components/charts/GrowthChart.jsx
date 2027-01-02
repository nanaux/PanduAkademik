import React, { useId, useMemo, useState } from 'react';
import './growth-chart.css';

/**
 * Pertumbuhan registri: 
 * - Batang = Volume dokumen per bulan (gradien biru profesional)
 * - Garis Emas (dengan panah) = Total dokumen terdaftar
 * - Garis Teal (dengan panah) = Dokumen tervalidasi sah
 */
const MONTHS_MIN = 6;
const MONTHS_MAX = 12;

const monthKey = (d) => d.getFullYear() * 12 + d.getMonth();

function buildSeries(docs, now = new Date()) {
  const created = docs.map(d => new Date(d.created_at)).filter(d => !Number.isNaN(d.getTime()));
  const end = monthKey(now);
  const first = created.length ? Math.min(...created.map(monthKey)) : end;
  const span = Math.min(Math.max(end - first + 1, MONTHS_MIN), MONTHS_MAX);
  const start = end - span + 1;

  const months = [];
  for (let k = start; k <= end; k++) {
    const y = Math.floor(k / 12);
    const m = k % 12;
    const monthEnd = new Date(y, m + 1, 1);
    const total = docs.filter(d => new Date(d.created_at) < monthEnd).length;
    const verified = docs.filter(d => d.verified_at && new Date(d.verified_at) < monthEnd).length;
    months.push({
      key: k,
      label: new Date(y, m, 1).toLocaleDateString('id-ID', { month: 'short' }),
      year: y,
      total,
      verified,
    });
  }
  return months;
}

/* Kurva halus melalui titik-titik (Bezier) */
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

const GrowthChart = ({ docs = [], height = 240 }) => {
  const titleId = useId();
  const [hover, setHover] = useState(null);
  const series = useMemo(() => buildSeries(docs), [docs]);

  const W = 560;
  const H = height;
  const pad = { top: 22, right: 28, bottom: 30, left: 34 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const rawMax = Math.max(1, ...series.map(s => s.total));
  const step = rawMax <= 4 ? 1 : rawMax <= 10 ? 2 : rawMax <= 25 ? 5 : Math.ceil(rawMax / 50) * 10;
  const max = Math.ceil(rawMax / step) * step || step;
  const yTicks = [];
  for (let v = 0; v <= max; v += step) yTicks.push(v);

  const band = plotW / series.length;
  const barW = Math.max(6, Math.min(band * 0.44, 20));
  const x = (i) => pad.left + band * i + band / 2;
  const y = (v) => pad.top + plotH - (v / max) * plotH;

  /* Grid halus */
  const minorY = [];
  for (let i = 0; i <= yTicks.length * 4; i++) minorY.push(pad.top + (plotH / ((yTicks.length - 1) * 4 || 4)) * i);
  const minorX = [];
  for (let i = 0; i <= series.length * 2; i++) minorX.push(pad.left + (band / 2) * i);

  const ptsTotal = series.map((s, i) => [x(i), y(s.total)]);
  const ptsVerified = series.map((s, i) => [x(i), y(s.verified)]);
  const last = series[series.length - 1];
  const prev = series[series.length - 2];
  const delta = last && prev ? last.total - prev.total : 0;

  return (
    <div className="gchart">
      <div className="gchart-head">
        <div>
          <span className="gchart-kicker">Pertumbuhan & Validasi Registri</span>
          <div className="gchart-big">
            <strong>{last?.total ?? 0}</strong>
            <span>dokumen</span>
            {delta !== 0 && <em className={delta > 0 ? 'up' : 'down'}>{delta > 0 ? '+' : ''}{delta} bulan ini</em>}
          </div>
        </div>
        <ul className="gchart-legend">
          <li><span className="lg-bar" /> Volume</li>
          <li><span className="lg-line gold" /> Total Terdaftar</li>
          <li><span className="lg-line teal" /> Terverifikasi</li>
        </ul>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="gchart-svg" role="img" aria-labelledby={titleId}
        onMouseLeave={() => setHover(null)}>
        <title id={titleId}>Pertumbuhan jumlah dokumen registri per bulan</title>

        <defs>
          {/* Gradien Batang Gradual Terinspirasi Gambar */}
          <linearGradient id="gchartBarGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#1e3a8a" stopOpacity="0.8" />
            <stop offset="50%" stopColor="#2563eb" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#60a5fa" stopOpacity="1" />
          </linearGradient>

          {/* Panah Arah Pertumbuhan */}
          <marker id="arrowGold" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#F59E0B" />
          </marker>
          <marker id="arrowTeal" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#14B8A6" />
          </marker>
        </defs>

        {/* Grid Minor & Major */}
        <g className="gchart-grid-minor">
          {minorY.filter(v => v <= pad.top + plotH + 0.5).map((v, i) => (
            <line key={`my${i}`} x1={pad.left} x2={W - pad.right} y1={v} y2={v} />
          ))}
          {minorX.map((v, i) => (
            <line key={`mx${i}`} x1={v} x2={v} y1={pad.top} y2={pad.top + plotH} />
          ))}
        </g>
        <g className="gchart-grid-major">
          {yTicks.map(v => (
            <g key={v}>
              <line x1={pad.left} x2={W - pad.right} y1={y(v)} y2={y(v)} />
              <text x={pad.left - 8} y={y(v) + 3.5} textAnchor="end" className="gchart-tick">{v}</text>
            </g>
          ))}
        </g>

        {/* Sumbu Koordinat */}
        <line className="gchart-axis" x1={pad.left} x2={pad.left} y1={pad.top} y2={pad.top + plotH} />
        <line className="gchart-axis" x1={pad.left} x2={W - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} />

        {/* Batang Data dengan Gradien Elegan */}
        {series.map((s, i) => {
          const h = (s.total / max) * plotH;
          return (
            <g key={s.key} onMouseEnter={() => setHover(i)}>
              <rect x={pad.left + band * i} y={pad.top} width={band} height={plotH} fill="transparent" />
              <rect
                className={`gchart-bar ${hover === i ? 'is-hover' : ''}`}
                x={x(i) - barW / 2}
                y={y(s.total)}
                width={barW}
                height={Math.max(h, s.total ? 2 : 0)}
                rx="3"
                fill="url(#gchartBarGrad)"
              />
              <text x={x(i)} y={H - 10} textAnchor="middle" className="gchart-label">
                {s.label}{(i === 0 || s.label.startsWith('Jan')) ? ` ${String(s.year).slice(2)}` : ''}
              </text>
            </g>
          );
        })}

        {/* Garis 1: Total Terdaftar (Kuning Emas dengan Panah) */}
        <path className="gchart-line-gold" d={smoothPath(ptsTotal)} markerEnd="url(#arrowGold)" />

        {/* Garis 2: Dokumen Terverifikasi (Cyan/Teal dengan Panah) */}
        <path className="gchart-line-teal" d={smoothPath(ptsVerified)} markerEnd="url(#arrowTeal)" />

        {/* Titik Akhir */}
        {last && (
          <>
            <circle className="gchart-dot gold" cx={ptsTotal[ptsTotal.length - 1][0]} cy={ptsTotal[ptsTotal.length - 1][1]} r="3" />
            <circle className="gchart-dot teal" cx={ptsVerified[ptsVerified.length - 1][0]} cy={ptsVerified[ptsVerified.length - 1][1]} r="3" />
          </>
        )}

        {hover !== null && (
          <line className="gchart-cursor" x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + plotH} />
        )}
      </svg>

      {hover !== null && (
        <div className="gchart-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <strong>{series[hover].label} {series[hover].year}</strong>
          <span>Total Terdaftar: {series[hover].total}</span>
          <span>Terverifikasi RAG: {series[hover].verified}</span>
        </div>
      )}
    </div>
  );
};

export default GrowthChart;
