import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { I18nProvider } from './i18n';
import { initTheme } from './theme';
import { registerServiceWorker, setupExternalLinks, setupNativeChrome } from './native';
import OfflineBanner from './components/common/OfflineBanner';

initTheme();
import { loadUploadLimits } from './config/uploads';
import './index.css';

registerServiceWorker();
setupExternalLinks();
setupNativeChrome();
const root = ReactDOM.createRoot(document.getElementById('root'));

/* Read the server's upload limits before the first paint (capped at 2.5s, and
   rendering goes ahead with the defaults if the backend is down). */
loadUploadLimits().finally(() => {
  root.render(
    <React.StrictMode>
      <I18nProvider>
        <BrowserRouter>
          <App />
          <OfflineBanner />
        </BrowserRouter>
      </I18nProvider>
    </React.StrictMode>,
  );
  /* The app has painted: fade the splash from index.html out, then remove it.
     First open in this session: keep it ~2.9s so the panda can run through its 5 poses;
     later reloads only briefly. Reduced-motion users get the same stickers with a plain fade. */
  const splash = document.getElementById('splash');
  if (splash) {
    let seen = false;
    try { seen = sessionStorage.getItem('pandu_splash_seen') === '1'; sessionStorage.setItem('pandu_splash_seen', '1'); } catch { /* ignore */ }
    const close = () => {
      splash.classList.add('is-leaving');
      setTimeout(() => { clearTimeout(window.__splashTimer); splash.remove(); }, 250);
    };
    if (seen) {
      // dibuka ulang di tab yang sama: cukup sekilas
      setTimeout(close, Math.max(0, 450 - (Date.now() - (window.__splashStart || Date.now()))));
    } else {
      // pembukaan pertama: tunggu kelima stiker selesai tampil (maks. 6 detik untuk berjaga-jaga)
      Promise.race([window.__splashDone || Promise.resolve(), new Promise(r => setTimeout(r, 3500))]).then(close);
    }
  }
});
