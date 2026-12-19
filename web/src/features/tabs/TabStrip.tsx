/* ============================================================
   TabStrip.tsx — the VS Code-style multi-tab bar (34px).
   The ACTIVE tab comes from the URL (/w/:wsId/:pageId).
   Breadcrumbs no longer consume page vertical space: hovering a
   tab for two seconds reveals its workspace → ancestors → page
   path, with a button that copies that page's URL.
   ============================================================ */
import { Fragment, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import { useSubspacePageCreation } from '../subspaces/useSubspacePageCreation';
import { ancestorsOf, pageIcon, pageIconCls, PAGES, TREES, WORKSPACES } from '../../lib/mockData';
import { generalSubspace, getPageSubspaceId, getSubspace, hasExplicitSubspaces, subspacePath, useSubspaces } from '../../lib/subspaces';
import { toast } from '../../lib/toast';
import { useTabs } from './store';
import { useSplitEditor } from './splitStore';

interface Props {
  wsId: string;
}

interface PathTip {
  id: string;
  ws: string;
  x: number;
  y: number;
  parts: string[];
}


/** Page data transferred from sidebar when dragging a tree row. */
interface SidebarPageData {
  pageId: string;
  wsId: string;
  title: string;
  icon: string;
  iconCls: string;
}

/** Clipboard with the same execCommand fallback used by page code blocks. */
async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* clipboard denied */ }
    ta.remove();
    return ok;
  }
}

export function TabStrip({ wsId }: Props) {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const tabs = useTabs((s) => s.tabs);
  const closeOne = useTabs((s) => s.closeOne);
  const reorderTabs = useTabs((s) => s.reorderTabs);
  const splitPageId = useSplitEditor((s) => s.pageId);
  const openSplit = useSplitEditor((s) => s.openSplit);
  const closeSplit = useSplitEditor((s) => s.closeSplit);
  const { createNotePage } = useSubspacePageCreation();
  /* Subspace changes also refresh the hover breadcrumb (General appears only
      after the user creates the first explicit subspace). */
  useSubspaces(wsId);
  const [pathTip, setPathTip] = useState<PathTip | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const pathTimer = useRef<number | undefined>(undefined);
  const hideTimer = useRef<number | undefined>(undefined);
  const copiedTimer = useRef<number | undefined>(undefined);
  const dragTimeout = useRef<number | undefined>(undefined);
  // Ref to track dragged index without closure staleness
  const draggedIndexRef = useRef<number | null>(null);

  const clearPathTip = () => {
    window.clearTimeout(pathTimer.current);
    window.clearTimeout(hideTimer.current);
    window.clearTimeout(copiedTimer.current);
    pathTimer.current = undefined;
    hideTimer.current = undefined;
    setPathTip(null);
    setCopiedId(null);
  };

  /* Give the pointer time to cross the 6px gap from tab to popover. Entering
     the popover cancels this hide; leaving it starts the same short grace. */
  const schedulePathHide = () => {
    window.clearTimeout(pathTimer.current);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(clearPathTip, 220);
  };
  const keepPathTip = () => window.clearTimeout(hideTimer.current);

  useEffect(() => () => {
    window.clearTimeout(pathTimer.current);
    window.clearTimeout(hideTimer.current);
    window.clearTimeout(copiedTimer.current);
    window.clearTimeout(dragTimeout.current);
  }, []);

  const pathParts = (id: string, ws: string): string[] => {
    const withSubspace = hasExplicitSubspaces(ws)
      ? (getSubspace(ws, getPageSubspaceId(ws, id)) ?? generalSubspace(ws)).name
      : null;
    return [
      WORKSPACES[ws]?.n ?? ws,
      ...(withSubspace ? [withSubspace] : []),
      ...ancestorsOf(id, TREES[ws] ?? []).map((a) => PAGES[a]?.t ?? 'Untitled'),
      PAGES[id]?.t ?? 'Untitled',
    ];
  };

  /** Delay the path popover by exactly two seconds; ordinary tab hovering
      stays quiet, and the old always-visible breadcrumb bar is gone. */
  const schedulePathTip = (id: string, ws: string, el: HTMLDivElement) => {
    clearPathTip();
    const parts = pathParts(id, ws);
    pathTimer.current = window.setTimeout(() => {
      const rect = el.getBoundingClientRect();
      const maxWidth = Math.min(560, window.innerWidth - 16);
      const x = Math.max(8, Math.min(rect.left, window.innerWidth - maxWidth - 8));
      setPathTip({ id, ws, x, y: rect.bottom + 6, parts });
    }, 2000);
  };

  const copyPageUrl = async (id: string, ws: string) => {
    const url = new URL(`/w/${encodeURIComponent(ws)}/${encodeURIComponent(id)}`, window.location.origin).href;
    const ok = await writeClipboard(url);
    if (!ok) {
      toast('Could not copy the page URL — clipboard permission was denied', 'error');
      return;
    }
    setCopiedId(id);
    window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopiedId(null), 1600);
    toast('Page URL copied to clipboard', 'content_copy');
  };

  const openInSplit = (id: string) => {
    if (!pageId) {
      toast('Open a page on the left first, then choose a second page', 'split_screen');
      return;
    }
    if (id === pageId) {
      toast('That page is already on the left — choose another tab', 'info');
      return;
    }
    openSplit(id);
  };

  const toggleSplit = () => {
    if (splitPageId) {
      closeSplit();
      return;
    }
    if (!pageId) {
      toast('Open a page on the left first, then choose a second page', 'split_screen');
      return;
    }
    const other = tabs.find((tab) => tab.id !== pageId);
    if (!other) {
      toast('Open another page first to use split view', 'split_screen');
      return;
    }
    openSplit(other.id);
  };

  /** Close a tab. When the active subspace loses its LAST tab, land on that
      subspace's home (not the parent workspace or another subspace's page). */
  const closeTab = (id: string) => {
    clearPathTip();
    if (id === splitPageId) closeSplit();
    const closedSpace = getPageSubspaceId(wsId, id);
    const next = closeOne(id);
    if (id !== pageId) return;
    const remaining = useTabs.getState().tabs;
    const sameSpace = remaining.find((tab) => getPageSubspaceId(wsId, tab.id) === closedSpace);
    if (sameSpace?.id === splitPageId || next === splitPageId) closeSplit();
    if (sameSpace) navigate(`/w/${wsId}/${sameSpace.id}`);
    else if (hasExplicitSubspaces(wsId)) navigate(subspacePath(wsId, closedSpace));
    else if (next) navigate(`/w/${wsId}/${next}`);
    else navigate(`/w/${wsId}`);
  };

  // ---- Drag and drop for tab reordering ----
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
    draggedIndexRef.current = index;
    e.currentTarget.classList.add('dragging');
  };

  const handleDragEnd = (e: React.DragEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.classList.remove('dragging');
    draggedIndexRef.current = null;
    const container = e.currentTarget.parentElement;
    if (container) {
      container.querySelectorAll('.mtab').forEach(el => el.classList.remove('drag-over'));
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.preventDefault();
    e.stopPropagation(); // Stop parent tabs-scroll from taking over tab reordering
    e.dataTransfer.dropEffect = 'move';
    const sourceIndex = draggedIndexRef.current;
    if (sourceIndex !== null && index !== sourceIndex) {
      e.currentTarget.classList.add('drag-over');
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.classList.remove('drag-over');
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation(); // Stop parent tabs-scroll from treating tab drop as sidebar drop
    const sourceIndex = draggedIndexRef.current;
    if (sourceIndex !== null && sourceIndex !== targetIndex) {
      reorderTabs(sourceIndex, targetIndex);
    }
    draggedIndexRef.current = null;
    e.currentTarget.classList.remove('drag-over');
    const container = e.currentTarget.parentElement;
    if (container) {
      container.querySelectorAll('.mtab').forEach(el => {
        el.classList.remove('dragging');
        el.classList.remove('drag-over');
      });
    }
  };

  // ---- Drag and drop from sidebar ----
  const handleSidebarDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    // Check if this is a sidebar page drop
    const data = e.dataTransfer.getData('application/x-loomy-page');
    if (data) {
      e.currentTarget.classList.add('sidebar-drag-over');
    }
  };

  const handleSidebarDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      e.currentTarget.classList.remove('sidebar-drag-over');
    }
  };

  const handleSidebarDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.classList.remove('sidebar-drag-over');
    const data = e.dataTransfer.getData('application/x-loomy-page');
    if (data) {
      try {
        const pageData: SidebarPageData = JSON.parse(data);
        // Only allow drops from the same workspace
        if (pageData.wsId === wsId) {
          const ensureOpen = useTabs.getState().ensureOpen;
          ensureOpen(pageData.pageId, pageData.wsId);
          navigate(`/w/${wsId}/${pageData.pageId}`);
          toast(`Opened "${pageData.title}"`, 'open_in_new');
        } else {
          toast('Cannot open page from a different workspace', 'error');
        }
      } catch {
        // Invalid data, ignore
      }
    }
  };

  return (
    <div className={'tabstrip' + (tabs.length > 0 ? ' on' : '')}>
      <div
        className="tabs-scroll"
        onDragOver={handleSidebarDragOver}
        onDragLeave={handleSidebarDragLeave}
        onDrop={handleSidebarDrop}
      >
        {tabs.map((t, index) => {
          const p = PAGES[t.id];
          if (!p) return null;
          const parts = pathParts(t.id, t.ws);
          return (
            <div
              key={t.id}
              className={'mtab' + (t.id === pageId ? ' active' : '') + (t.dirty ? ' dirty' : '')}
              aria-label={`${p.t} — ${parts.join(' / ')}`}
              aria-describedby={pathTip?.id === t.id ? `tab-path-${t.id}` : undefined}
              role="button"
              tabIndex={0}
              draggable={true}
              onClick={() => { clearPathTip(); navigate(`/w/${t.ws}/${t.id}`); }}
              onMouseEnter={(e) => schedulePathTip(t.id, t.ws, e.currentTarget)}
              onMouseLeave={schedulePathHide}
              onMouseDown={(e) => {
                if (e.button === 1) { e.preventDefault(); closeTab(t.id); } // middle-click
              }}
              onDragStart={(e) => handleDragStart(e, index)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, index)}
            >
              <span className={'msr ico ' + pageIconCls(p)}>{pageIcon(p)}</span>
              <span className="mt-title">{p.t}</span>
              <span className="mt-dot" />
              <button
                className="mt-split"
                data-tip="Open in split view"
                aria-label={`Open ${p.t} in split view`}
                onClick={(e) => { e.stopPropagation(); openInSplit(t.id); }}
              >
                <span className="msr">split_screen</span>
              </button>
              <button
                className="mt-close"
                data-tip="Close tab"
                aria-label="Close tab"
                onClick={(e) => { e.stopPropagation(); closeTab(t.id); }}
              >
                <span className="msr">close</span>
              </button>
            </div>
          );
        })}
      </div>
      <div className="tab-tools">
        <button
          className={'tt-btn' + (splitPageId ? ' on' : '')}
          data-tip={splitPageId ? 'Close split view' : 'Split editor right'}
          aria-label={splitPageId ? 'Close split view' : 'Split editor right'}
          onClick={toggleSplit}
        >
          <span className="msr">split_screen</span>
        </button>
        {/* contextual, like the topbar Create: child of the open page,
            or top level when only the workspace home is open */}
        <button
          className="tt-btn"
          data-tip={pageId ? `New page under ${PAGES[pageId]?.t ?? 'this page'}` : 'New page in this workspace'}
          onClick={() => createNotePage(wsId, pageId ?? null)}
        >
          <span className="msr">add</span>
        </button>
      </div>
      {pathTip && createPortal(
        <div
          id={`tab-path-${pathTip.id}`}
          className="mt-path-tip"
          role="group"
          aria-label={`Page path for ${PAGES[pathTip.id]?.t ?? 'page'}`}
          style={{ left: pathTip.x, top: pathTip.y }}
          onMouseEnter={keepPathTip}
          onMouseLeave={schedulePathHide}
        >
          <span className="mt-path-text">
            {pathTip.parts.map((part, i) => (
              <Fragment key={`${i}-${part}`}>
                {i > 0 && <span className="msr">chevron_right</span>}
                <span className={i === pathTip.parts.length - 1 ? 'cur' : ''}>{part}</span>
              </Fragment>
            ))}
          </span>
          <button
            type="button"
            className={'mt-path-copy' + (copiedId === pathTip.id ? ' copied' : '')}
            aria-label={`Copy URL for ${PAGES[pathTip.id]?.t ?? 'page'}`}
            title="Copy page URL"
            onClick={(e) => {
              e.stopPropagation();
              void copyPageUrl(pathTip.id, pathTip.ws);
            }}
          >
            <span className="msr">{copiedId === pathTip.id ? 'check' : 'content_copy'}</span>
            {copiedId === pathTip.id ? 'Copied' : 'Copy URL'}
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}
