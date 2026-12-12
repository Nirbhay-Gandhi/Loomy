/* ============================================================
   AppView.tsx — the body of a micro-app page (0.10.0).

   Renders the registered entry URL in a sandboxed iframe using the
   design doc §4.5 contract VERBATIM ("the section to treat as law"):

     sandbox="allow-scripts allow-forms allow-popups allow-modals
              allow-same-origin"
     referrerPolicy="no-referrer"  allow="clipboard-write"
     width/height 100%, border 0

   The pillars that make allow-same-origin safe: the app is on its OWN
   origin (the registry refuses Loomy's origin and non-https URLs,
   except dev localhost — see NewAppForm.urlCheck), and no Loomy
   credential ever crosses into the frame.

   Panel states:
     • REGISTERED  → header strip (hosting, description, storage chip,
                     open in new tab) + the iframe + a loading veil that
                     lifts on onLoad. If nothing loads in 12 s the veil
                     turns into a "still loading" hint — a cross-origin
                     iframe can't report its errors, so silence is all
                     we ever get.
     • UNREGISTERED (no URL — e.g. pages from older snapshots)
                     → an empty state with a Register button that
                     opens the app-settings modal.
   ============================================================ */
import { useEffect, useState } from 'react';
import type { PageInfo } from '../../types';
import { useAppForm } from './appFormStore';

interface Props {
  pageId: string;
  page: PageInfo; // the ty:'app' page (PageView guarantees the type)
}

export function AppView({ pageId, page }: Props) {
  const url = page.app?.url ?? '';
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const openSettings = useAppForm((s) => s.openAppSettings);

  /* reset the loading state whenever the URL changes (settings saved
     with a different entry URL must show the veil again) */
  useEffect(() => {
    setLoaded(false);
    setSlow(false);
  }, [url]);

  /* 12 s without onLoad → assume the origin is slow/down; the veil
     turns into a quiet hint instead of a frozen spinner */
  useEffect(() => {
    if (!url || loaded) return;
    const t = window.setTimeout(() => setSlow(true), 12_000);
    return () => window.clearTimeout(t);
  }, [url, loaded]);

  /* ---------- unregistered: empty state ---------- */
  if (!url) {
    return (
      <div className="app-embed app-empty">
        <span className="msr ae-ic">widgets</span>
        <b>Nothing registered yet</b>
        <p>
          This is a micro-app page without an app attached. Register one — or generate it first
          with the built-in prompt — and it will run right here, sandboxed on its own origin.
        </p>
        <button className="btn-pri" type="button" onClick={() => openSettings(pageId)}>
          <span className="msr">link</span>Register an app
        </button>
      </div>
    );
  }

  /* ---------- registered: the §4.5 embed ---------- */
  return (
    <div className="app-embed">
      <div className="app-embed-head">
        <span className="msr">widgets</span>
        <div className="aeh-mid">
          <b>{page.app?.host && page.app.host !== 'Other' ? page.app.host : 'Micro-app'}</b>
          {page.app?.desc && <small>{page.app.desc}</small>}
        </div>
        <span className="ae-chip" title="Where the app keeps its data — its own project, never Loomy's">
          <span className="msr xs">database</span>{page.app?.store ?? 'None'}
        </span>
        <a
          className="ae-open"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          title="Open the app in a full browser tab"
        >
          <span className="msr xs">open_in_new</span>Open
        </a>
      </div>
      <div className="app-frame">
        <iframe
          src={url}
          title={page.t}
          sandbox="allow-scripts allow-forms allow-popups allow-modals allow-same-origin"
          referrerPolicy="no-referrer"
          allow="clipboard-write"
          style={{ width: '100%', height: '100%', border: 0 }}
          onLoad={() => setLoaded(true)}
        />
        {!loaded && (
          <div className="app-load">
            {!slow ? (
              <>
                <span className="msr ws-boot-spin">progress_activity</span>
                <span>Loading the app…</span>
              </>
            ) : (
              <div className="al-slow">
                <b>Still loading — or the origin is down.</b>
                <small>
                  Cross-origin frames can't report errors. Check the entry URL in App settings,
                  and run the design doc's 60-second review checklist before trusting a
                  generated app.
                </small>
                <button className="btn-sub" type="button" onClick={() => openSettings(pageId)}>
                  <span className="msr">settings</span>App settings
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
