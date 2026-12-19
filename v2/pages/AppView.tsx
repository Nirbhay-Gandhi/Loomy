/* ==========================================================
   AppView.tsx — the body of a micro-app page.

   Two kinds (page.app.kind):
   • 'url'  (0.10.0) — the registered entry URL in a sandboxed iframe
     (design doc §4.5): the app lives on its OWN origin, so
     allow-same-origin is safe there (NewAppForm.urlCheck refuses
     Loomy's origin and non-https URLs, except dev localhost).
   • 'code' (0.12.0) — a BUILT-IN app: its files are stored in Loomy,
     uploaded to the dev app host (web/appHost.ts) and served on the
     app's OWN origin, <pageId>.localhost. A real origin means real
     storage, IndexedDB, modules, Supabase/Firebase; the same-origin
     policy keeps it out of Loomy.

   Both kinds speak the bridge protocol (lib/appBridge.ts): the host
   injects it into code apps; hosted apps opt in by pasting the
   snippet from Edit app. useAppBridge handles the messages.
   ========================================================== */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { appHeightMode, filesSize, fmtSize, pickEntry } from '../../lib/appFiles';
import { appFileUrl, appOrigin, appResetUrl, LOOMY_PAGE_PATH, publishApp } from '../../lib/appHost';
import { editedLabel, PAGES } from '../../lib/mockData';
import { useShare } from './shareStore';
import { toast } from '../../lib/toast';
import type { PageInfo } from '../../types';
import { MoreMenu, type MoreEntry } from '../../components/ui/MoreMenu';
import { useMovePage } from './moveStore';
import { useLibraryUi } from '../library/libraryStore';
import { useTrashUi } from './trashStore';
import { useToggleFavPage } from './favourites';
import { useDataTick } from '../../lib/dataTick';
import { useAppForm } from './appFormStore';
import { Spinner } from '../../components/ui/Spinner';

interface Props {
  pageId: string;
  page: PageInfo; // the ty:'app' page (PageView guarantees the type)
}

export function AppView(props: Props) {
  return props.page.app?.kind === 'code' ? <CodeAppView {...props} /> : <UrlAppView {...props} />;
}

function EmptyApp({ pageId, title, text }: { pageId: string; title: string; text: string }) {
  const openSettings = useAppForm((s) => s.openAppSettings);
  return (
    <div className="app-embed app-empty">
      <span className="msr ae-ic">widgets</span>
      <b>{title}</b>
      <p>{text}</p>
      <button className="btn-pri" type="button" onClick={() => openSettings(pageId)}>
        <span className="msr">edit</span>Set up the app
      </button>
    </div>
  );
}

/* ---------------- the bridge (shared by both kinds) ---------------- */

interface BridgeMsg {
  __loomy?: number;
  type?: string;
  path?: unknown;
  message?: unknown;
  height?: unknown;
  overflow?: unknown;
}

/* Auto-height safety: a frame taller than this is almost certainly a loop. */
const MAX_APP_HEIGHT = 30_000;

/**
 * Messages from the embedded app. Accepted only from THIS frame's window
 * and the app's own origin; every field is type-checked.
 * Auto height: `grow` turns on once the app overflows its window-sized
 * frame; from then on the frame is at least `contentH` tall.
 */
function useAppBridge(frameRef: RefObject<HTMLIFrameElement | null>, origin: string | null, autoHeight: boolean) {
  const navigate = useNavigate();
  const [grow, setGrow] = useState(false);
  const [contentH, setContentH] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [needsWindow, setNeedsWindow] = useState(false);
  const growRef = useRef(false);
  const frozen = useRef(false);
  const growthTimes = useRef<number[]>([]);
  const lastH = useRef(0);

  const stopGrowing = useCallback(() => {
    growRef.current = false;
    setGrow(false);
    setContentH(0);
    growthTimes.current = [];
    lastH.current = 0;
  }, []);

  /** Call whenever the app (re)starts. */
  const reset = useCallback(() => {
    stopGrowing();
    frozen.current = false;
    setErrors([]);
    setNeedsWindow(false);
  }, [stopGrowing]);

  useEffect(() => {
    if (!origin) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== origin || !frameRef.current || e.source !== frameRef.current.contentWindow) return;
      const m = e.data as BridgeMsg;
      if (!m || typeof m !== 'object' || m.__loomy !== 1) return;
      if (m.type === 'open-page' && typeof m.path === 'string' && LOOMY_PAGE_PATH.test(m.path.split('#')[0]) && /^(#[^\s]{0,200})?$/.test(m.path.slice(m.path.split('#')[0].length))) {
        navigate(m.path); // WorkspaceView opens the page as a tab, or switches to its open tab
      } else if (m.type === 'size' && typeof m.height === 'number' && Number.isFinite(m.height)) {
        if (!autoHeight || frozen.current) return;
        if (!growRef.current) {
          if (m.overflow !== true) return; // fits its frame: window-filling apps stay as they are
          growRef.current = true;
          setGrow(true);
        }
        const h = Math.min(Math.max(0, m.height), MAX_APP_HEIGHT);
        /* Loop guard: content that keeps growing because the frame grew (e.g. a
           100vh section) would never settle. 8 growths within 2 s = give up. */
        if (h > lastH.current + 1) {
          const now = performance.now();
          growthTimes.current = [...growthTimes.current.filter((t) => now - t < 2000), now];
          if (growthTimes.current.length >= 8 || h >= MAX_APP_HEIGHT) {
            stopGrowing();
            frozen.current = true;
            toast('This app keeps resizing itself, so it is shown at window height', 'height');
            return;
          }
        }
        lastH.current = h;
        setContentH(h);
      } else if (m.type === 'needs-window') {
        setNeedsWindow(true);
      } else if (m.type === 'error' && typeof m.message === 'string') {
        const msg = m.message.slice(0, 300);
        setErrors((prev) => (prev.length >= 20 ? prev : [...prev, msg]));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [frameRef, origin, autoHeight, navigate, stopGrowing]);

  /* switching Height to "fit" in Edit app takes effect immediately */
  useEffect(() => { if (!autoHeight) stopGrowing(); }, [autoHeight, stopGrowing]);

  return {
    frameStyle: grow ? { minHeight: contentH } : undefined,
    errors,
    needsWindow,
    dismissWindow: () => setNeedsWindow(false),
    reset,
  };
}

function ErrorChip({ count, onClick }: { count: number; onClick: () => void }) {
  if (!count) return null;
  return (
    <button type="button" className="ae-chip ae-err" title="Errors reported by the app's code" onClick={onClick}>
      <span className="msr xs">error</span>
      {count} error{count === 1 ? '' : 's'}
    </button>
  );
}

function ErrorList({ errors, pageId }: { errors: string[]; pageId: string }) {
  const openSettings = useAppForm((s) => s.openAppSettings);
  return (
    <div className="ae-errors">
        {errors.map((e, i) => <div key={i}><span className="msr xs">error</span>{e}</div>)  }
        <small>Errors come from the app&rsquo;s own code. Fix it in <a onClick = { () => openSettings(pageId) }>Edit app</a>.</small>
    </div>
  );
}

function NeedsWindowBanner({ href, onDismiss }: { href: string; onDismiss: () => void }) {
  return (
    <div className="ae-banner">
      <span className="msr xs">folder_open</span>
      <span>This app opens files on your computer. Browsers only allow that in a full tab, not inside an embedded page.</span>
      <a className="btn-pri" href={href} target="_blank" rel="noopener noreferrer">
        <span className="msr">open_in_new</span>Open in new tab
      </a>
      <button type="button" className="cf-x" title="Dismiss" onClick={onDismiss}>
        <span className="msr xs">close</span>
      </button>
    </div>
  );
}

/* The app header IS the page header (0.13.0): title, Edit, Reload, Full
   screen and a ⋯ menu; status chips appear only when there is something
   to report (errors). */
function AppHeader({ pageId, page, icon, onReload, onFullscreen, chips, menu }: {
  pageId: string;
  page: PageInfo;
  icon: string;
  onReload: () => void;
  onFullscreen: () => void;
  chips?: ReactNode;
  menu: MoreEntry[];
}) {
  const openSettings = useAppForm((s) => s.openAppSettings);
  return (
    <div className="app-embed-head">
      <span className="msr aeh-ic">{icon}</span>
      <h1 className="app-title" title={page.t}>{page.t}</h1>
      {chips}
      <div className="aeh-acts">
        <button type="button" className="act-btn" onClick={() => openSettings(pageId)}>
          <span className="msr">edit</span>Edit
        </button>
        <button type="button" className="act-btn" onClick={onReload} title="Restart the app">
          <span className="msr xs">refresh</span>Reload
        </button>
        <button type="button" className="act-btn ico-only" onClick={onFullscreen} title="Full screen" aria-label="Full screen">
          <span className="msr xs">fullscreen</span>
        </button>
        <MoreMenu entries={menu} />
      </div>
    </div>
  );
}

const pageActions = (pageId: string, toggleFav: (id: string) => void): MoreEntry[] => [
  { icon: 'star', fill: !!PAGES[pageId]?.fav, label: PAGES[pageId]?.fav ? 'Remove from favourites' : 'Add to favourites', onSelect: () => toggleFav(pageId) },
  { icon: 'share', label: 'Share', onSelect: () => useShare.getState().open(pageId) },
  { icon: 'drive_file_move', label: 'Move…', onSelect: () => useMovePage.getState().open(pageId) },
  { icon: 'delete', label: 'Move to trash…', danger: true, onSelect: () => useTrashUi.getState().askDelete(pageId) },
];

/* ---------------- built-in (code) apps ---------------- */

type Phase = 'publishing' | 'running' | 'resetting' | 'failed';

function CodeAppView({ pageId, page }: Props) {
  const toggleFav = useToggleFavPage();
  useDataTick((s) => s.n); // re-render when the favourite star changes
  const app = page.app!;
  const files = useMemo(() => app.files ?? [], [app.files]);
  const entry = pickEntry(files, app.entry);
  const origin = appOrigin(pageId);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const bridge = useAppBridge(frameRef, origin, appHeightMode(app) === 'auto');
  const { reset: resetBridge } = bridge;

  const [runId, setRunId] = useState(0);
  const [phase, setPhase] = useState<Phase>('publishing');
  const phaseRef = useRef<Phase>('publishing');
  const [src, setSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const go = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  /* Upload the current files to the app host, then (re)load the app's origin.
     Runs on mount, when the code changes, and on Reload / after Reset data. */
  useEffect(() => {
    if (!entry) return;
    let cancelled = false;
    go('publishing');
    setLoaded(false);
    setShowErrors(false);
    resetBridge();
    publishApp(pageId, files, entry).then(
      () => {
        if (cancelled) return;
        setSrc(`${appFileUrl(pageId, entry)}?run=${Date.now()}`);
        go('running');
      },
      () => { if (!cancelled) go('failed'); },
    );
    return () => { cancelled = true; };
  }, [pageId, files, entry, runId, resetBridge]);

  if (!entry) {
    return (
      <EmptyApp
        pageId={pageId}
        title="No HTML file yet"
        text="A built-in app needs at least one .html file (usually index.html). Add or paste your app's code and it will run right here."
      />
    );
  }

  const restart = () => setRunId((r) => r + 1);
  const resetData = () => {
    if (!window.confirm("Delete everything this app has saved in this browser (storage, IndexedDB, cookies)? This can't be undone.")) return;
    go('resetting');
    setLoaded(false);
    setSrc(appResetUrl(pageId));
  };
  const onFrameLoad = () => {
    if (phaseRef.current === 'resetting') {
      toast('App data cleared', 'delete_sweep');
      restart();
      return;
    }
    setLoaded(true);
  };
  const store = app.store === 'Loomy' || !app.store ? 'Browser' : app.store;
  const fullTab = appFileUrl(pageId, entry);

  return (
    <div className="app-embed" ref={wrapRef}>
      <AppHeader
        pageId={pageId}
        page={page}
        icon="code"
        onReload={restart}
        onFullscreen={() => { void wrapRef.current?.requestFullscreen?.(); }}
        chips={<ErrorChip count={bridge.errors.length} onClick={() => setShowErrors((v) => !v)} />}
        menu={[
          {
            info: [
              `Built-in app · ${files.length} file${files.length === 1 ? '' : 's'} · ${fmtSize(filesSize(files))}`,
              `Data: ${store === 'Browser' ? 'browser storage' : store}`,
              `Created ${page.when} · ${editedLabel(page)}`,
            ],
          },
          'divider',
          ...pageActions(pageId, toggleFav),
          { icon: 'inventory_2', label: page.app?.library ? 'Update library item…' : 'Save to library…', onSelect: () => useLibraryUi.getState().openSave(pageId) },
          'divider',
          ...(phase === 'running' ? [{ icon: 'open_in_new', label: 'Open in new tab', href: fullTab } as MoreEntry] : []),
          { icon: 'delete_sweep', label: 'Reset app data…', onSelect: resetData, danger: true },
        ]}
      />
      {bridge.needsWindow && <NeedsWindowBanner href={fullTab} onDismiss={bridge.dismissWindow} />}
      {showErrors && bridge.errors.length > 0 && <ErrorList errors={bridge.errors} pageId={pageId} />}
      <div className="app-frame" style={bridge.frameStyle}>
        {src && (
          <iframe
            ref={frameRef}
            src={src}
            title={page.t}
            /* The app is on its own origin, so allow-same-origin only gives it
               ITS OWN storage. No allow-top-navigation: it can't move Loomy's tab. */
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"
            allow="clipboard-read; clipboard-write; fullscreen; geolocation; camera; microphone; display-capture; web-share; autoplay"
            referrerPolicy="no-referrer"
            onLoad={onFrameLoad}
          />
        )}
        {phase === 'failed' ? (
          <div className="app-load">
            <div className="al-slow">
              <b>Couldn&rsquo;t start the app.</b>
              <small>The local app host didn&rsquo;t answer. It runs inside the dev server (<code>npm run dev</code>).</small>
              <button className="btn-sub" type="button" onClick={restart}>
                <span className="msr">refresh</span>Try again
              </button>
            </div>
          </div>
        ) : !loaded && (
          <div className="app-load">
            <Spinner />
            <span>{phase === 'resetting' ? 'Clearing app data…' : 'Starting the app…'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- hosted (url) apps ---------------- */

function UrlAppView({ pageId, page }: Props) {
  const toggleFav = useToggleFavPage();
  useDataTick((s) => s.n);
  const url = page.app?.url ?? '';
  const origin = useMemo(() => { try { return new URL(url).origin; } catch { return null; } }, [url]);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const bridge = useAppBridge(frameRef, origin, appHeightMode(page.app) === 'auto');
  const { reset: resetBridge } = bridge;
  const [runId, setRunId] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const openSettings = useAppForm((s) => s.openAppSettings);

  /* reset whenever the URL changes (settings saved with a different entry
     URL must show the veil again and forget the old app's size) */
  useEffect(() => {
    setLoaded(false);
    setSlow(false);
    setShowErrors(false);
    resetBridge();
  }, [url, runId, resetBridge]);

  /* 12 s without onLoad → assume the origin is slow/down; the veil
     turns into a quiet hint instead of a frozen spinner */
  useEffect(() => {
    if (!url || loaded) return;
    const t = window.setTimeout(() => setSlow(true), 12_000);
    return () => window.clearTimeout(t);
  }, [url, loaded]);

  if (!url) {
    return (
      <EmptyApp
        pageId={pageId}
        title="Nothing registered yet"
        text="This micro-app page has no app attached. Paste your app's code, or register the URL where it's hosted, and it will run right here in a sandboxed frame."
      />
    );
  }

  return (
    <div className="app-embed" ref={wrapRef}>
      <AppHeader
        pageId={pageId}
        page={page}
        icon="widgets"
        onReload={() => setRunId((r) => r + 1)}
        onFullscreen={() => { void wrapRef.current?.requestFullscreen?.(); }}
        chips={<ErrorChip count={bridge.errors.length} onClick={() => setShowErrors((v) => !v)} />}
        menu={[
          {
            info: [
              `Hosted app · ${origin ? new URL(url).host : url}${page.app?.host && page.app.host !== 'Other' ? ` (${page.app.host})` : ''}`,
              `Data: ${page.app?.store ?? 'None'}`,
              `Created ${page.when} · ${editedLabel(page)}`,
            ],
          },
          'divider',
          ...pageActions(pageId, toggleFav),
          'divider',
          { icon: 'open_in_new', label: 'Open in new tab', href: url },
        ]}
      />
      {bridge.needsWindow && <NeedsWindowBanner href={url} onDismiss={bridge.dismissWindow} />}
      {showErrors && bridge.errors.length > 0 && <ErrorList errors={bridge.errors} pageId={pageId} />}
      <div className="app-frame" style={bridge.frameStyle}>
        <iframe
          key={runId}
          ref={frameRef}
          src={url}
          title={page.t}
          sandbox="allow-scripts allow-forms allow-popups allow-modals allow-same-origin"
          referrerPolicy="no-referrer"
          allow="clipboard-write"
          onLoad={() => setLoaded(true)}
        />
        {!loaded && (
          <div className="app-load">
            {!slow ? (
              <>
                <Spinner />
                <span>Loading the app…</span>
              </>
            ) : (
              <div className="al-slow">
                <b>Still loading — or the origin is down.</b>
                <small>
                  Cross-origin frames can't report errors. Check the entry URL in Edit app,
                  and review a generated app's code before trusting it.
                </small>
                <button className="btn-sub" type="button" onClick={() => openSettings(pageId)}>
                  <span className="msr">edit</span>Edit app
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}