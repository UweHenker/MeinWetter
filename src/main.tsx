import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Element #root fehlt in index.html');

// MW-21: Nach einem Update (neues MSI, neues Deployment) übernimmt der neue Service Worker
// sofort (autoUpdate). Damit nicht die alte, zwischengespeicherte App sichtbar bleibt, lädt die
// Seite dann einmal neu. Beim allerersten Besuch (noch kein Service Worker) passiert nichts.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (neuGeladen) return;
    neuGeladen = true;
    window.location.reload();
  });
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
