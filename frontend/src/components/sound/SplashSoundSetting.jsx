import React, { useState } from 'react';
import { Volume2, VolumeX, Play } from 'lucide-react';
import { useI18n } from '../../i18n';
import './sound.css';

const KEY = 'pandu_sound';
const read = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };

/* Saklar suara "Pan-du!" di splash + tombol dengar contoh. */
const SplashSoundSetting = () => {
  const { t } = useI18n();
  const [on, setOn] = useState(read);
  const toggle = () => {
    const next = !on;
    setOn(next);
    try { localStorage.setItem(KEY, next ? 'on' : 'off'); } catch { /* ignore */ }
  };
  const preview = () => { const a = new Audio('/sound/pandu.mp3'); a.volume = 0.7; a.play().catch(() => {}); };
  return (
    <div className="sound-setting">
      <button type="button" role="switch" aria-checked={on} className={`sound-switch${on ? ' is-on' : ''}`} onClick={toggle}>
        <span className="sound-knob" aria-hidden="true" />
        <span className="sound-label">{on ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />} {t('sound.splash')}</span>
      </button>
      <button type="button" className="sound-preview" onClick={preview}>
        <Play size={14} aria-hidden="true" /> {t('sound.preview')}
      </button>
    </div>
  );
};

export default SplashSoundSetting;
