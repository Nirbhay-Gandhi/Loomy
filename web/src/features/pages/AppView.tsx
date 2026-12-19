/* ============================================================
   AppView.tsx — the body of a micro-app page.

   Two sources, two different security postures:

   • HOSTED APP (source === 'url', 0.10.0 path, unchanged)
     Renders the registered entry URL in a sandboxed iframe using
     the design doc §4.5 contract VERBATIM:

       sandbox="allow-scripts allow-forms allow-popups allow-modals
                allow-same-origin"
       referrerPolicy="no-referrer"  allow="clipboard-write"
       width/height 100%, border 0

     allow-same-origin is safe here ONLY because the app lives on
     its OWN origin (urlCheck refuses Loomy's origin and non-https
     URLs, except dev localhost), and no Loomy credential ever
     crosses into the frame.

   • FILE APP (source === 'files')
     The app's HTML/CSS/JS files live with the page. microAppRuntime
     compiles them into one HTML document; we serve it from a blob:
     URL inside an iframe with:

       sandbox="allow-scripts allow-forms allow-modals allow-popups"
       (NO allow-same-origin — opaque origin)
       referrerPolicy="no-referrer"  credentialless  allow="clipboard-write"

     The opaque origin is the hard boundary: scripts cannot read
     Loomy's DOM, localStorage, cookies or globals. A per-app
     localStorage shim posts mutations to this component, which
     validates event.source + app id and persists them under its own
     namespace (appStorage.ts). Runtime errors are reported back by
     the injected bootstrap and shown in a dismissible bar.

   Panel states (all share the same app page header: title, Edit,
   Reload and the ⋯ menu; secondary actions/metadata live in the menu):
     • REGISTERED  → header + iframe + loading veil.
     • UNREGISTERED / no files / no HTML entry → header + empty state
       with the right next action (Register / Add or Open App files).
   ============================================================ */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppFile, PageInfo } from '../../types';
import { appSource, resolveEntry } from '../../lib/appFiles';
import { applyAppStorageOp, clearAppStorage, loadAppStorage } from '../../lib/appStorage';
import { APP_MSG_SOURCE, compileMicroApp } from '../../lib/microAppRuntime';
import { toast } from '../../lib/toast';
import { useAppForm } from './appFormStore';
import { PageActionsMenu, standardPageMenuItems, type PageMenuItem } from './PageActionsMenu';

interface Props {
  pageId: string;
  page: PageInfo; // the ty:'app' page (PageView guarantees the type)
  fillViewport: boolean;
  onToggleFill: () => void;
}

const EMPTY_FILES: AppFile[] = [];

/* ---------- the app page's ONLY header ----------
   PageView deliberately renders no note headline for app pages. This strip
   owns the app title and just three controls: Edit (registration settings),
   Reload, and the shared ⋯ menu. Files, opening, viewport, data and the
   ordinary page actions all live in that menu. */
interface AppHeaderProps extends Props {
  onReload: () => void;
  canReload: boolean;
  showFiles: boolean;
  openHref?: string;
  onOpenStandalone?: () => void;
  onClearData?: () => void;
  entryLabel?: string;
}

function AppPageHeader({
  pageId,
  page,
  fillViewport,
  onToggleFill,
  onReload,
  canReload,
  showFiles,
  openHref,
  onOpenStandalone,
  onClearData,
  entryLabel,
}: AppHeaderProps) {
  const openSettings = useAppForm((s) => s.openAppSettings);
  const openFiles = useAppForm((s) => s.openAppFiles);
  const app = page.app;
  const source = appSource(app);

  const appItems: PageMenuItem[] = [];
  if (showFiles) {
    appItems.push({
      id: 'files', icon: 'code', label: 'App files',
      title: 'Edit this app’s HTML, CSS and JavaScript files',
      onClick: () => openFiles(pageId),
    });
  }
  if (openHref) {
    appItems.push({
      id: 'open', icon: 'open_in_new', label: 'Open app', href: openHref,
      title: 'Open the app in a full browser tab',
    });
  }
  if (onOpenStandalone) {
    appItems.push({
      id: 'open', icon: 'open_in_new', label: 'Open in tab', onClick: onOpenStandalone,
      title: 'Run outside the sandbox in a new tab — only open apps you trust',
    });
  }
  if (canReload) {
    appItems.push({
      id: 'viewport',
      icon: fillViewport ? 'unfold_less' : 'unfold_more',
      label: fillViewport ? 'Default view' : 'Fill page',
      title: fillViewport ? 'Return to the default embedded height' : 'Stretch the app down to fill the page',
      checked: fillViewport,
      onClick: onToggleFill,
    });
  }
  if (onClearData) {
    appItems.push({
      id: 'clear', icon: 'delete_sweep', label: 'Clear app data', danger: true,
      title: 'Clear this app’s saved local data; its files are not affected',
      onClick: onClearData,
    });
  }
  const standard = standardPageMenuItems();
  if (appItems.length) standard[0] = { ...standard[0], dividerBefore: true };

  return (
    <div className="app-embed-head app-page-head">
      <div className="aeh-mid app-page-title"><h1>{page.t}</h1></div>
      <button
        className="ae-open"
        type="button"
        title="Edit app settings"
        onClick={() => openSettings(pageId)}
      >
        <span className="msr xs">edit</span>Edit
      </button>
      <button
        className="ae-open"
        type="button"
        title={canReload ? 'Reload the app' : 'Nothing to reload yet'}
        disabled={!canReload}
        onClick={onReload}
      >
        <span className="msr xs">refresh</span>Reload
      </button>
      <PageActionsMenu
        items={[...appItems, ...standard]}
        buttonClassName="ae-open ae-icon"
        meta={(
          <>
            <span>{source === 'files' ? 'In-page sandbox' : (app?.host && app.host !== 'Other' ? app.host : 'Micro-app')}</span>
            {app?.desc && <span>{app.desc}</span>}
            {entryLabel && <span>Entry: {entryLabel}</span>}
            <span>Storage: {app?.store ?? 'None'}</span>
            <span><b>Created by You</b> on {page.when}</span>
          </>
        )}
      />
    </div>
  );
}

export function AppView(props: Props) {
  if (appSource(props.page.app) === 'files') return <FileAppView {...props} />;
  return <HostedAppView {...props} />;
}

/* ---------- hosted URL app (0.10.0 — contract unchanged) ---------- */
function HostedAppView({ pageId, page, fillViewport, onToggleFill }: Props) {
  const url = page.app?.url ?? '';
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [nonce, setNonce] = useState(0);
  const openSettings = useAppForm((s) => s.openAppSettings);
  const openFiles = useAppForm((s) => s.openAppFiles);
  const reload = () => {
    setLoaded(false);
    setSlow(false);
    setNonce((n) => n + 1);
  };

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
      <div className="app-embed">
        <AppPageHeader
          pageId={pageId} page={page} fillViewport={fillViewport} onToggleFill={onToggleFill}
          onReload={reload} canReload={false} showFiles
        />
        <div className="app-empty">
          <span className="msr ae-ic">widgets</span>
          <b>Nothing registered yet</b>
          <p>
            This is a micro-app page without an app attached. Register a hosted app — or generate it
            first with the built-in prompt — or add HTML/CSS/JS files that run right here in an
            isolated in-page sandbox.
          </p>
          <div className="app-empty-acts">
            <button className="btn-pri" type="button" onClick={() => openFiles(pageId)}>
              <span className="msr">code</span>Add app files
            </button>
            <button className="btn-sub" type="button" onClick={() => openSettings(pageId)}>
              <span className="msr">link</span>Register a hosted app
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- registered: the §4.5 embed ---------- */
  return (
    <div className="app-embed">
      <AppPageHeader
        pageId={pageId} page={page} fillViewport={fillViewport} onToggleFill={onToggleFill}
        onReload={reload} canReload showFiles={false} openHref={url}
      />
      <div className="app-frame">
        <iframe
          key={`${url}:${nonce}`}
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

/* ---------- in-page file app (opaque-origin sandbox) ---------- */
function FileAppView({ pageId, page, fillViewport, onToggleFill }: Props) {
  const app = page.app;
  const files = app?.files ?? EMPTY_FILES;
  const entry = resolveEntry(files, app?.entry);
  const openFiles = useAppForm((s) => s.openAppFiles);
  const openSettings = useAppForm((s) => s.openAppSettings);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [nonce, setNonce] = useState(0);
  const [docUrl, setDocUrl] = useState('');
  const [loadedUrl, setLoadedUrl] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);

  /* Ref callback: attach the non-standard-but-useful credentialless
     attribute (unsupported browsers simply ignore it). */
  const setIframe = useCallback((el: HTMLIFrameElement | null) => {
    iframeRef.current = el;
    if (el) el.setAttribute('credentialless', '');
  }, []);

  /* Compile files → blob: document. Runs again whenever the saved files
     change, the entry changes, or Reload/Clear bumps nonce. Storage is
     read fresh so a reload picks up the parent-persisted snapshot. */
  useEffect(() => {
    if (!entry) {
      setDocUrl('');
      setWarnings([]);
      setRuntimeError(null);
      setCompileError(null);
      return;
    }
    let objectUrl = '';
    try {
      const compiled = compileMicroApp({
        pageId,
        files,
        entry,
        storage: loadAppStorage(pageId),
      });
      objectUrl = URL.createObjectURL(new Blob([compiled.html], { type: 'text/html;charset=utf-8' }));
      setDocUrl(objectUrl);
      setWarnings(compiled.warnings);
      setRuntimeError(null);
      setCompileError(null);
    } catch (err) {
      setDocUrl('');
      setWarnings([]);
      setRuntimeError(null);
      setCompileError(err instanceof Error ? err.message : String(err));
    }
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [pageId, files, entry, nonce]);

  /* Messages from the sandboxed iframe: per-app storage ops and runtime
     errors. event.source must be THIS iframe's window and the app id
     must match — nothing else is ever trusted. */
  useEffect(() => {
    if (!entry) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow) return;
      const data: unknown = e.data;
      if (!data || typeof data !== 'object') return;
      const msg = data as Record<string, unknown>;
      if (msg.source !== APP_MSG_SOURCE || msg.appId !== pageId) return;
      if (msg.type === 'storage') {
        const op = msg.op;
        if (op === 'clear') {
          applyAppStorageOp(pageId, { op: 'clear' });
        } else if (op === 'remove' && typeof msg.key === 'string') {
          applyAppStorageOp(pageId, { op: 'remove', key: msg.key });
        } else if (op === 'set' && typeof msg.key === 'string' && typeof msg.value === 'string') {
          applyAppStorageOp(pageId, { op: 'set', key: msg.key, value: msg.value });
        }
      } else if (msg.type === 'runtime-error') {
        const message = typeof msg.message === 'string' ? msg.message : 'Script error';
        const where = typeof msg.where === 'string' ? msg.where : '';
        const line = typeof msg.line === 'number' ? msg.line : 0;
        const suffix = where ? ` (${where}${line ? `:${line}` : ''})` : line ? ` (line ${line})` : '';
        setRuntimeError(`${message}${suffix}`);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [pageId, entry]);

  const loaded = !!docUrl && loadedUrl === docUrl;

  /* loading veil hint after 8 s (local blobs normally load instantly,
     so this only appears if navigation was somehow blocked) */
  useEffect(() => {
    setSlow(false);
    if (!docUrl || loaded) return;
    const t = window.setTimeout(() => setSlow(true), 8_000);
    return () => window.clearTimeout(t);
  }, [docUrl, loaded]);

  /* ---------- no files yet ---------- */
  if (files.length === 0) {
    return (
      <div className="app-embed">
        <AppPageHeader
          pageId={pageId} page={page} fillViewport={fillViewport} onToggleFill={onToggleFill}
          onReload={() => setNonce((n) => n + 1)} canReload={false} showFiles
        />
        <div className="app-empty">
          <span className="msr ae-ic">code</span>
          <b>No app files yet</b>
          <p>
            Add HTML, CSS and JavaScript files to this page. They are stored with the page and run
            in an isolated, opaque-origin sandbox — no access to Loomy&rsquo;s DOM, cookies or data.
          </p>
          <div className="app-empty-acts">
            <button className="btn-pri" type="button" onClick={() => openFiles(pageId)}>
              <span className="msr">note_add</span>Add app files
            </button>
            <button className="btn-sub" type="button" onClick={() => openSettings(pageId)}>
              <span className="msr">settings</span>App settings
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- files exist but there is no HTML entry ---------- */
  if (!entry) {
    return (
      <div className="app-embed">
        <AppPageHeader
          pageId={pageId} page={page} fillViewport={fillViewport} onToggleFill={onToggleFill}
          onReload={() => setNonce((n) => n + 1)} canReload={false} showFiles
        />
        <div className="app-empty">
          <span className="msr ae-ic">html</span>
          <b>No HTML entry file</b>
          <p>
            This app has {files.length} file{files.length === 1 ? '' : 's'} but no .html entry to
            run. Add an index.html (or set another HTML file as the entry) in App files.
          </p>
          <div className="app-empty-acts">
            <button className="btn-pri" type="button" onClick={() => openFiles(pageId)}>
              <span className="msr">code</span>Open App files
            </button>
            <button className="btn-sub" type="button" onClick={() => openSettings(pageId)}>
              <span className="msr">settings</span>App settings
            </button>
          </div>
        </div>
      </div>
    );
  }

  const clearData = () => {
    if (!window.confirm('Clear this app\u2019s saved local data? Its files are not affected.')) return;
    clearAppStorage(pageId);
    setNonce((n) => n + 1);
    toast('App local data cleared', 'delete_sweep');
  };

  /* Run the compiled app as a top-level document in a new browser tab.
     That bypasses iframe restrictions (e.g. File System Access API's
     showOpenFilePicker/showSaveFilePicker), at the cost of the opaque
     origin: the standalone document is same-origin with Loomy, so it
     is NOT sandboxed — the user should only open apps they trust.
     The bootstrap runs in "standalone" mode and persists localStorage
     directly under loomy-appdata-v1:<pageId> (shared with the iframe
     bridge on this origin). The opener reference is severed. */
  const openInNewTab = () => {
    if (!entry) return;
    let objectUrl = '';
    try {
      const compiled = compileMicroApp({
        pageId,
        files,
        entry,
        storage: loadAppStorage(pageId),
        standalone: true,
      });
      objectUrl = URL.createObjectURL(new Blob([compiled.html], { type: 'text/html;charset=utf-8' }));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not compile this app', 'error');
      return;
    }
    const win = window.open(objectUrl, '_blank');
    if (!win) {
      URL.revokeObjectURL(objectUrl);
      toast('Pop-up blocked — allow pop-ups for this site and try again', 'block');
      return;
    }
    try { win.opener = null; } catch { /* opener is already gone */ }
    /* Keep the blob URL alive while the new tab is open so refreshing it
       still works; revoke it shortly after the tab closes. */
    const closeTimer = window.setInterval(() => {
      let closed = false;
      try { closed = win.closed; } catch { closed = true; }
      if (closed) {
        window.clearInterval(closeTimer);
        URL.revokeObjectURL(objectUrl);
      }
    }, 2000);
    toast('Opened outside the sandbox in a new tab — full browser APIs enabled', 'open_in_new');
  };

  /* ---------- the opaque-origin embed ---------- */
  return (
    <div className="app-embed app-embed-files">
      <AppPageHeader
        pageId={pageId} page={page} fillViewport={fillViewport} onToggleFill={onToggleFill}
        onReload={() => setNonce((n) => n + 1)} canReload showFiles
        onOpenStandalone={openInNewTab} onClearData={clearData} entryLabel={entry}
      />

      {warnings.length > 0 && (
        <div className="app-warn">
          <span className="msr xs">warning</span>
          <span>
            {warnings.slice(0, 3).join(' \u00b7 ')}
            {warnings.length > 3 ? ` \u00b7 +${warnings.length - 3} more` : ''}
          </span>
        </div>
      )}
      {runtimeError && (
        <div className="app-err">
          <span className="msr xs">error</span>
          <span>{runtimeError}</span>
          <button className="icon-btn" type="button" title="Dismiss error" onClick={() => setRuntimeError(null)}>
            <span className="msr xs">close</span>
          </button>
        </div>
      )}

      <div className="app-frame">
        {docUrl && (
          <iframe
            key={docUrl}
            ref={setIframe}
            src={docUrl}
            title={page.t}
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            referrerPolicy="no-referrer"
            allow="clipboard-write"
            style={{ width: '100%', height: '100%', border: 0 }}
            onLoad={() => setLoadedUrl(docUrl)}
          />
        )}
        {docUrl && !loaded && (
          <div className="app-load">
            {!slow ? (
              <>
                <span className="msr ws-boot-spin">progress_activity</span>
                <span>Starting sandboxed app…</span>
              </>
            ) : (
              <div className="al-slow">
                <b>Still starting the sandboxed app.</b>
                <small>
                  Check App files for script errors, or reload. Uncaught errors are reported in
                  the bar above when the runtime can catch them.
                </small>
                <button className="btn-sub" type="button" onClick={() => openFiles(pageId)}>
                  <span className="msr">code</span>Open App files
                </button>
              </div>
            )}
          </div>
        )}
        {!docUrl && compileError && (
          <div className="app-load">
            <div className="al-slow">
              <b>Could not start this app.</b>
              <small>{compileError}</small>
              <button className="btn-sub" type="button" onClick={() => openFiles(pageId)}>
                <span className="msr">code</span>Open App files
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
