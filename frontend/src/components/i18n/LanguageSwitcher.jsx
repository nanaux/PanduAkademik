import React, { useId } from 'react';
import { Globe } from 'lucide-react';
import { LANGS, useI18n } from '../../i18n';
import './LanguageSwitcher.css';

/* Pemilih bahasa: ID · EN · 中文. `tone="dark"` untuk latar navy (sidebar admin, hero).
   `compact` hanya menampilkan singkatan (ID/EN/中文) agar muat di header HP. */
const LanguageSwitcher = ({ tone = 'light', compact = false, className = '' }) => {
  const { lang, setLang, t } = useI18n();
  const id = useId();
  return (
    <div className={`lang-switch is-${tone}${compact ? ' is-compact' : ''} ${className}`.trim()}>
      <Globe size={15} aria-hidden="true" />
      <label htmlFor={id} className="sr-only">{t('lang.choose')}</label>
      <select id={id} value={lang} onChange={e => setLang(e.target.value)} title={t('lang.choose')}>
        {LANGS.map(l => <option key={l.code} value={l.code}>{compact ? l.short : l.label}</option>)}
      </select>
    </div>
  );
};

export default LanguageSwitcher;
