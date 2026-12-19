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
import { pageIcon, pageIconCls, PAGES } from '../../lib/mockData';
import { useSplitEditor } from '../tabs/splitStore';
import { toast } from '../../lib/toast';
import { WelcomePage } from './WelcomePage';
import { useWorkspaceTree, useWorkspaces } from './queries';
import { SubspacesHome } from '../subspaces/SubspacesHome';
import {
  filterTreeForSubspace,
  GENERAL_SUBSPACE_ID,
  getPageSubspaceId,
  getSubspace,
  subspacePath,
  useSubspaces,
} from '../../lib/subspaces';

interface Props {
  wsId: string;
}

export function WorkspaceView({ wsId }: Props) {
  const { pageId, subspaceId } = useParams();
  const navigate = useNavigate();
  const wsQ = useWorkspaces();
  const workspaces = wsQ.data;
  const treeQ = useWorkspaceTree(wsId);
  const explicitSpaces = useSubspaces(wsId);
  const hasSubspaces = explicitSpaces.length > 0;
  const validSubspaceId = subspaceId && (
    subspaceId === GENERAL_SUBSPACE_ID || explicitSpaces.some((space) => space.id === subspaceId)
  ) ? subspaceId : null;
  const splitPageId = useSplitEditor((s) => s.pageId);
  const openSplit = useSplitEditor((s) => s.openSplit);
  const closeSplit = useSplitEditor((s) => s.closeSplit);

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

  /* Unknown subspace deep link → parent Home (never a wrong/empty space). */
  useEffect(() => {
    if (!subspaceId || validSubspaceId || !workspaces?.[wsId]) return;
    toast('That subspace link is no longer valid — opened the workspace home', 'link_off');
    navigate(`/w/${wsId}`, { replace: true });
  }, [subspaceId, validSubspaceId, workspaces, wsId, navigate]);

  /* Split is session-only and scoped to this workspace. Home closes it;
      opening the right page on the left swaps the previous main page right
      instead of ever showing the same page twice. */
  useEffect(() => { closeSplit(); }, [wsId, closeSplit]);
  const previousMainRef = useRef<string | null>(pageId ?? null);
  useEffect(() => {
    if (!pageId) {
      closeSplit();
      previousMainRef.current = null;
      return;
    }
    if (splitPageId === pageId) {
      const previous = previousMainRef.current;
      if (previous && previous !== pageId && PAGES[previous]) openSplit(previous);
      else closeSplit();
    }
    previousMainRef.current = pageId;
  }, [pageId, splitPageId, openSplit, closeSplit]);
  useEffect(() => {
    if (splitPageId && (!PAGES[splitPageId] || PAGES[splitPageId].ws !== wsId)) closeSplit();
  }, [splitPageId, wsId, closeSplit]);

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

  const pageSpaceId = pageId ? getPageSubspaceId(wsId, pageId) : null;
  const activeSpaceId = validSubspaceId ?? (hasSubspaces ? pageSpaceId : null);
  const activeSpace = activeSpaceId ? getSubspace(wsId, activeSpaceId) : null;
  const fullTree = treeQ.data ?? [];
  const visibleTree = activeSpaceId ? filterTreeForSubspace(fullTree, wsId, activeSpaceId) : fullTree;
  const showSidebar = !!pageId || !!validSubspaceId || !hasSubspaces;
  const sidebarHome = activeSpaceId ? subspacePath(wsId, activeSpaceId) : `/w/${wsId}`;
  const splitPage = splitPageId ? PAGES[splitPageId] : null;
  const splitTree = splitPageId && hasSubspaces
    ? filterTreeForSubspace(fullTree, wsId, getPageSubspaceId(wsId, splitPageId))
    : visibleTree;
  const pageContent = pageId ? (
    <PageView key={pageId} ws={ws} wsId={wsId} pageId={pageId} tree={visibleTree} />
  ) : validSubspaceId && activeSpace ? (
    <WelcomePage ws={ws} tree={visibleTree} subspace={activeSpace} />
  ) : hasSubspaces ? (
    <SubspacesHome ws={ws} />
  ) : (
    <WelcomePage ws={ws} tree={fullTree} />
  );

  return (
    <>
      {/* Parent Home becomes subspace tickets only after the first explicit
          subspace. Subspace homes and open pages get the filtered sidebar. */}
      {showSidebar && (
        <Sidebar
          ws={ws}
          tree={visibleTree}
          activePageId={pageId ?? null}
          homePath={sidebarHome}
          contextName={activeSpace?.name}
          subspaceMode={hasSubspaces || !!validSubspaceId}
          subspaceId={activeSpaceId ?? undefined}
        />
      )}
      <div className="wsmain">
        <TabStrip wsId={wsId} />
        {splitPage ? (
          <div className="editor-split">
            <div className="editor-pane main-pane">
              <div className="ed-scroll">{pageContent}</div>
            </div>
            <div className="editor-pane side-pane">
              <div className="split-pane-bar">
                <span className={'msr ico ' + pageIconCls(splitPage)}>{pageIcon(splitPage)}</span>
                <span className="split-pane-title">{splitPage.t}</span>
                <button className="icon-btn" type="button" data-tip="Close split view" aria-label="Close split view" onClick={closeSplit}>
                  <span className="msr">close</span>
                </button>
              </div>
              <div className="ed-scroll">
                <PageView key={`split-${splitPageId}`} ws={ws} wsId={wsId} pageId={splitPageId!} tree={splitTree} />
              </div>
            </div>
          </div>
        ) : (
          <div className="ed-scroll">{pageContent}</div>
        )}
      </div>
    </>
  );
}
