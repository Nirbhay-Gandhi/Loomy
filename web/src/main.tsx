/* ============================================================
   main.tsx — entry point.
   Creates the React root, sets up the query client (the cache
   behind useQuery) and loads every stylesheet once, globally.
   Also guards against STALE BUNDLES: if some cache layer
   (browser HTTP cache, a proxy) hands the browser an old copy
   of the app while the dev server has newer code, the booting
   app detects the mismatch and reloads itself once — so the
   first load after `npm run dev` can no longer be an outdated
   version that only a hard refresh would fix.
   ============================================================ */
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { queryClient } from './lib/queryClient';
import './styles/tokens.css';
import './styles/shared.css';
import './styles/topbar.css';
import './styles/home.css';
import './styles/sidebar.css';
import './styles/workspace.css';
import './styles/modal.css';
import './styles/appfiles.css';
import './styles/subspaces.css';

console.info(`[Loomy] v${__APP_VERSION__}`);

/**
 * Fresh-bundle guard (0.8.2).
 *
 * THE PROBLEM THIS SOLVES
 *   Bug reports: "after `npm run dev` the first load shows an OLD
 *   version (old toasts, old behavior) and only a force refresh picks
 *   up the new code" — and the follow-on "after a reload the app shows
 *   the home page while the URL still says /w/dsa/dp" (old bundles
 *   predate the router, so they render whatever they want under any
 *   URL). Every symptom of a stale bundle, from any cache layer.
 *
 * THE FIX
 *   The running bundle knows its own version (__APP_VERSION__, baked
 *   in at transform time). On boot it asks the dev server, with a
 *   no-store, cache-busting request, what version is on disk NOW.
 *   Mismatch → the browser is running old code → one reload with a
 *   ?loomyV=<serverVersion> marker.
 *
 * NO RELOAD LOOPS
 *   • The marker doubles as the guard: if the reload is served stale
 *     AGAIN and the versions still disagree, the marker already equals
 *     the server version and we stop — surfacing the problem instead
 *     of ping-ponging.
 *   • When the versions agree and a marker is left over from that one
 *     rescue reload, it is stripped so URLs stay clean.
 */
function guardAgainstStaleBundle(): void {
  fetch(`/__loomy_version?t=${Date.now()}`, { cache: 'no-store' })
    .then((r) => (r.ok ? (r.json() as Promise<{ v?: string }>) : null))
    .then((live) => {
      const serverV = live?.v;
      if (!serverV || serverV === __APP_VERSION__) {
        // healthy bundle — clean up the rescue marker if we added one
        const url = new URL(window.location.href);
        if (url.searchParams.has('loomyV')) {
          url.searchParams.delete('loomyV');
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
        return;
      }
      const url = new URL(window.location.href);
      if (url.searchParams.get('loomyV') === serverV) {
        console.warn(
          `[Loomy] still served v${__APP_VERSION__} while the dev server has v${serverV} ` +
          '(a cache layer between the browser and the dev server is holding old code) — ' +
          'use a hard refresh (Ctrl/Cmd+Shift+R) once; the rescue reload will not retry.',
        );
        return;
      }
      console.warn(
        `[Loomy] this page is running v${__APP_VERSION__} but the dev server has v${serverV} ` +
        '— reloading to pick up the current code',
      );
      url.searchParams.set('loomyV', serverV);
      window.location.replace(url.toString());
    })
    .catch(() => {
      /* server unreachable — nothing to compare against; the page keeps
         running whatever bundle booted it */
    });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

guardAgainstStaleBundle();
