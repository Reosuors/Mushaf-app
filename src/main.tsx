import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './kit/liquid-glass.css';
import './kit/liquid-glass.js';
import './liquidGlassTrial.css';
import './redesign.css';
import { installLiquidGlass } from './liquidGlassTrial';
import { installRedesignBackdrop } from './redesign';

// Register Service Worker for full offline capabilities
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => reg.update().catch(() => {})).catch((err) => {
      console.log('SW registration note:', err);
    });
  });
}

installLiquidGlass();
installRedesignBackdrop();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
