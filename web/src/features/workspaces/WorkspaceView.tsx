/* ============================================================
   WorkspaceView.tsx — everything inside a workspace.
   Layout copies the prototype:
     section.view.wsview > aside.sidebar + rail + div.wsmain
   and .wsmain holds, in order:
     .tabstrip  → open tabs (TabStrip)
     .editorbar → formatting toolbar while editing (EditorBar)
     .ed-scroll → welcome page (no pageId) or PageView

   The URL drives the tabs: whenever wsId/pageId change we
   prune tabs of other workspaces (prototype rule: tabs are
   per workspace), make sure the URL's page has a tab, and
   sync the store's active tab. A pasted deep link therefore
   opens the page as a fresh tab automatically.
   ============================================================ */
import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Sidebar } from '../../components/layout/Sidebar';
import { discardPageIfEmpty } from '../pages/queries';
import { PageView } from '../pages/PageView';
import { TabStrip } from '../tabs/TabStrip';
import { useTabs } from '../tabs/store';
import { PAGES } from '../../lib/mockData';
import { toast } from '../../lib/toast';
import { WelcomePage } from './WelcomePage';
import { useWorkspaceTree, useWorkspaces } from './queries';

interface Props {
  wsId: string;
}

export function WorkspaceView({ wsId }: Props) {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const wsQ = useWorkspaces();
  const workspaces = wsQ.data;
  const treeQ = useWorkspaceTree(wsId);

  const pruneTo = useTabs((s) => s.pruneTo);
  const ensureOpen = useTabs((s) => s.ensureOpen);
  const setActive = useTabs((s) => s.setActive);

  useEffect(() => {
    pruneTo(wsId);
    if (pageId && PAGES[pageId]) ensureOpen(pageId, wsId);
    setActive(pageId ?? null);
  }, [wsId, pageId, pruneTo, ensureOpen, setActive]);

  /* ---------- route reconciliation (0.8.1) ----------
     The URL promises the screen it names — that is the whole point
     of the router. When the DATA can't honor that promise (a typo'd
     or shared link, a deleted page, or the demo world reset), the
     view must never silently turn into some OTHER screen under the
     old URL — that mismatch ("home page but the URL says /w/dsa/arr")
     was exactly the bug report that motivated this guard.

     How real apps handle dead links (Confluence: 404 page, Notion:
     redirect to the nearest valid screen) translated to Loomy:
       • unknown workspace → back to /workspaces
       • unknown page      → to that workspace's home
       • page that lives in ANOTHER workspace → honor the deep link,
         move the URL to the page's real workspace
     Each redirect uses replace (no junk history entry) and a toast
     explains what happened. Runs once the workspace list has loaded,
     then on every wsId/pageId change — so it also self-heals while
     the user is on an already-open view. */
  useEffect(() => {
    /* never judge before the data arrives — and never judge while a
       refetch is in flight: an invalidated query still serves the OLD
       cached snapshot until the fresh one lands, and redirecting on that
       stale copy is exactly the "created a workspace and got bounced
       back home" race (fixed in useCreateWorkspace by seeding the
       cache; this guard holds the door for every other path). */
    if (!wsQ.isSuccess || wsQ.isFetching) return;
    if (!workspaces?.[wsId]) {
      toast('That workspace link is no longer valid — back to the workspaces home', 'link_off');
      navigate('/workspaces', { replace: true });
    } else if (pageId && !PAGES[pageId]) {
      toast('That page link is no longer valid — opened the workspace home instead', 'link_off');
      navigate(`/w/${wsId}`, { replace: true });
    } else if (pageId && PAGES[pageId].ws !== wsId) {
      toast(`That page lives in “${workspaces?.[PAGES[pageId].ws]?.n ?? 'another workspace'}” — moved you there`, 'move_item');
      navigate(`/w/${PAGES[pageId].ws}/${pageId}`, { replace: true });
    }
  }, [wsQ.isSuccess, wsQ.isFetching, workspaces, wsId, pageId, navigate]);

  /* ---- the "no empty pages" rule (user rule, kept forever) ----
     When the URL moves OFF a page that never got a title or any
     body content, discard it — it was an accidental shell, not a
     page. Two cases cover every path:
       1. pageId changed inside this workspace (clicked another
          tree row / tab, closed the tab, went to the ws home) →
          compare previous vs current in an effect;
       2. the whole workspace view unmounted (switched workspace
          or went back to /workspaces) → unmount guard.
     A ref instead of an effect cleanup for case 1: React
     StrictMode double-invokes mount effects in dev, and a cleanup
     there would discard the page you just opened. */
  const lastPageRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = lastPageRef.current;
    lastPageRef.current = pageId ?? null;
    if (prev && prev !== pageId) void discardPageIfEmpty(prev);
  }, [pageId]);
  useEffect(
    () => () => {
      const left = lastPageRef.current;
      lastPageRef.current = null;
      if (!left) return;
      /* the URL still points at the page? Then this unmount is a
         remount (StrictMode), not a navigation — keep the page. */
      const m = window.location.pathname.match(/^\/w\/[^/]+\/([^/]+)/);
      if (m && m[1] === left) return;
      void discardPageIfEmpty(left);
    },
    [],
  );

  const ws = workspaces?.[wsId];
  if (!ws) {
    /* The URL promises a workspace; the workspace list is still arriving
       (cold deep-link load, browser restart, dev-server reload). Never
       blank here: an explicit loading state keeps "URL ↔ view" honest —
       the view is BOOTING, not some other screen. */
    return (
      <div className="ws-boot">
        <span className="msr ws-boot-spin">progress_activity</span>
        <span>Loading workspace…</span>
      </div>
    );
  }

  return (
    <>
      {/* activePageId highlights the open page's row in the tree */}
      <Sidebar ws={ws} tree={treeQ.data ?? []} activePageId={pageId ?? null} />
      <div className="wsmain">
        <TabStrip wsId={wsId} />
        <div className="ed-scroll">
          {pageId ? (
            <PageView key={pageId} ws={ws} wsId={wsId} pageId={pageId} tree={treeQ.data ?? []} />
          ) : (
            <WelcomePage ws={ws} tree={treeQ.data ?? []} />
          )}
        </div>
      </div>
    </>
  );
}
