import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme } from '../../theme';
import { useI18n } from '../../i18n';
import './ThemeSwitcher.css';

const OPTIONS = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

/* variant="toggle": satu tombol ikon (terang <-> gelap) untuk header & sidebar.
   variant="segmented": tiga pilihan Terang / Gelap / Ikuti perangkat (Pengaturan). */
const ThemeSwitcher = ({ variant = 'toggle', tone = 'light', className = '' }) => {
  const { pref, theme, setPref } = useTheme();
  const { t } = useI18n();

  if (variant === 'segmented') {
    return (
      <div className={`theme-seg ${className}`.trim()} role="radiogroup" aria-label={t('theme.label')}>
        {OPTIONS.map(({ value, icon: Icon }) => (
          <button key={value} type="button" role="radio" aria-checked={pref === value}
                  className={pref === value ? 'is-on' : ''} onClick={() => setPref(value)}>
            <Icon size={15} aria-hidden="true" /> {t(`theme.${value}`)}
          </button>
        ))}
      </div>
    );
  }

  const next = theme === 'dark' ? 'light' : 'dark';
  const Icon = theme === 'dark' ? Sun : Moon;
  return (
    <button type="button" className={`theme-toggle is-${tone} ${className}`.trim()} onClick={() => setPref(next)}
            aria-label={t(next === 'dark' ? 'theme.toDark' : 'theme.toLight')} title={t(next === 'dark' ? 'theme.toDark' : 'theme.toLight')}>
      <Icon size={16} aria-hidden="true" />
    </button>
  );
};

export default ThemeSwitcher;
