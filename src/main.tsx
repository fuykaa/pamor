import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './style.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { watchForUpdates } from './app/update';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Hanya di hasil build: saat pengembangan, service worker akan menyajikan kode lama dari cache.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(watchForUpdates)
      .catch((error) => console.warn('Mode offline tidak aktif:', error));
  });
}
