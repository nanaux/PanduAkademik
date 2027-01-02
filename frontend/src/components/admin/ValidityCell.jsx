import React from 'react';
import { ArrowRight, Infinity as InfinityIcon, AlertTriangle, Hourglass } from 'lucide-react';
import { useI18n } from '../../i18n';
import './validity.css';

const DAY = 86400000;

/* Periode berlaku dokumen: "mulai -> sampai", lengkap dengan penanda warna.
   - tanpa tanggal akhir  : "Sampai dicabut" (biru)
   - sisa <= 30 hari      : amber, dengan sisa hari
   - sudah lewat          : merah
   - selain itu           : hijau */
const ValidityCell = ({ doc }) => {
  const { t } = useI18n();
  const raw = doc.validUntilRaw;
  const fmt = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const from = doc.validFrom ? fmt(doc.validFrom) : (doc.year && doc.year !== '-' ? String(doc.year) : null);

  let tone = 'open';
  let until = t('common.untilRevoked');
  let hint = null;
  let Icon = InfinityIcon;

  if (raw) {
    const diff = new Date(raw).getTime() - Date.now();
    until = fmt(raw);
    if (diff < 0) { tone = 'ended'; Icon = AlertTriangle; hint = t('validity.ended'); }
    else if (diff <= 30 * DAY) { tone = 'soon'; Icon = Hourglass; hint = t('validity.daysLeft', { n: Math.max(1, Math.ceil(diff / DAY)) }); }
    else { tone = 'ok'; Icon = null; }
  }

  return (
    <div className={`validity-cell is-${tone}`}>
      <div className="validity-range">
        {from && <><span className="validity-from">{from}</span><ArrowRight size={12} aria-hidden="true" /></>}
        <span className="validity-until">{Icon && <Icon size={12} aria-hidden="true" />}{until}</span>
      </div>
      {hint && <span className="validity-hint">{hint}</span>}
    </div>
  );
};

export default ValidityCell;
