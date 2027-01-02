import React from 'react';
import './status-bars.css';

/**
 * Horizontal bar list: label left, thin bar, count + share right.
 * data: [{ key, label, value, tone }]   tone: verified | waiting | expired | revoked
 * Bars are scaled to the total, so their lengths read as shares of the registry.
 */
const StatusBars = ({ data = [], total, caption = '' }) => {
  const sum = total ?? data.reduce((acc, d) => acc + d.value, 0);
  const share = (v) => (sum > 0 ? (v / sum) * 100 : 0);

  return (
    <figure className="sbars" aria-label={caption}>
      <ul className="sbars-list">
        {data.map((d) => {
          const pct = share(d.value);
          return (
            <li className="sbars-row" key={d.key}>
              <span className="sbars-label">
                <span className={`sbars-dot is-${d.tone}`} aria-hidden="true" />
                {d.label}
              </span>
              <span className="sbars-track" aria-hidden="true">
                <span className={`sbars-fill is-${d.tone}`} style={{ width: `${pct}%` }} />
              </span>
              <span className="sbars-num">
                <strong>{d.value}</strong>
                <span>{Math.round(pct)}%</span>
              </span>
            </li>
          );
        })}
      </ul>
      <figcaption className="sbars-foot">
        <span>Total</span>
        <strong>{sum} dokumen</strong>
      </figcaption>
    </figure>
  );
};

export default StatusBars;

