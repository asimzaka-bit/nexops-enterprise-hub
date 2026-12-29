import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Prevent stale service workers from serving outdated bundles or caching
// auth, session, or maintenance-status responses across Vercel deployments.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        for (const registration of registrations) {
          void registration.unregister();
        }
      })
      .catch(() => {});
  });
}

// Recover cleanly once if an open tab requests a superseded hashed chunk
// immediately after a new GitHub -> Vercel deployment.
if (typeof window !== 'undefined') {
  const CHUNK_RELOAD_KEY = 'nexops_chunk_reload_at';
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
      if (Date.now() - lastReload > 15_000) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        event.preventDefault();
        window.location.reload();
      }
    } catch {
      // Ignore storage access errors in restricted browser contexts.
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
