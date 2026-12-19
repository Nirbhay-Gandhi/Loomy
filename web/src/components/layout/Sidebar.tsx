/* ============================================================
   Sidebar.tsx — workspace sidebar.
   Workspace header (avatar, name, star, switch menu) · Home ·
   page tree · footer (Add page, collapse).

   Tree rows + Add page are wired to the router:
     • clicking a row navigates to /w/:wsId/:pageId, which opens
       the page as a tab (the URL is the single source of truth)
     • "Add page" creates a page and navigates to its new URL

   Returns a FRAGMENT with two siblings: the <aside class="sidebar">
   AND the narrow <div class="side-exp"> rail that appears when the
   sidebar is collapsed. That keeps the DOM exactly like the
   prototype:  section.view > aside + rail + main.
   ============================================================ */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { WorkspaceMenu } from '../../features/workspaces/WorkspaceMenu';
import { SubspaceMenu } from '../../features/subspaces/SubspaceMenu';
import { useSubspacePageCreation } from '../../features/subspaces/useSubspacePageCreation';
import { ancestorsOf, normKid, pageIcon, pageIconCls, PAGES } from '../../lib/mockData';
import { toast } from '../../lib/toast';
import type { TreeNode, Workspace } from '../../types';

interface Props {
  ws: Workspace;
  tree: TreeNode[];
  /** Page open in the URL right now — its tree row gets the highlight. */
  activePageId: string | null;
  /** Home destination (parent or current subspace). */
  homePath?: string;
  /** Optional current-subspace label under the workspace name. */
  contextName?: string;
  /** Use the subspace switcher instead of the parent-workspace switcher. */
  subspaceMode?: boolean;
  /** Current subspace id for the switcher's checkmark. */
  subspaceId?: string;
}

/* ---- helpers ------------------------------------------------ */

/** Ids of nodes that have children (they start expanded). */
function parentIds(nodes: TreeNode[], into: Set<string>): Set<string> {
  nodes.forEach((n) => {
    if (n.kids?.length) {
      into.add(n.id);
      parentIds(n.kids.map(normKid), into);
    }
  });
  return into;
}

/* ---- one tree row (recursive for children) ------------------ */

function TreeRow({
  node,
  wsId,
  activeId,
  expanded,
  onToggle,
}: {
  node: TreeNode;
  wsId: string;
  activeId: string | null;
  expanded: Set<string>;
  onToggle: (id: string) => void;
}) {
  const navigate = useNavigate();
  const p = PAGES[node.id];
  if (!p) return null;
  const hasKids = !!node.kids?.length;
  const open = hasKids && expanded.has(node.id);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    e.dataTransfer.effectAllowed = 'copy';
    // Store page info for drop target (tab strip)
    e.dataTransfer.setData('application/x-loomy-page', JSON.stringify({
      pageId: node.id,
      wsId: wsId,
      title: p.t,
      icon: pageIcon(p),
      iconCls: pageIconCls(p),
    }));
    e.currentTarget.classList.add('dragging');
  };

  const handleDragEnd = (e: React.DragEvent<HTMLDivElement>) => {
    e.currentTarget.classList.remove('dragging');
  };

  return (
    <>
      <div
        className={'t-row' + (node.id === activeId ? ' active' : '') + (open ? '' : ' closed')}
        data-page={node.id}
        title={p.t}
        onClick={() => navigate(`/w/${wsId}/${node.id}`)}
        draggable={true}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <span
          className={'msr chev' + (hasKids ? '' : ' hid')}
          onClick={(e) => { e.stopPropagation(); if (hasKids) onToggle(node.id); }}
        >
          expand_more
        </span>
        <span className={'msr ico ' + pageIconCls(p)}>{pageIcon(p)}</span>
        <span className="lbl">{p.t}</span>
        <span className="row-acts">
          <span
            className="mini"
            data-tip="Star"
            onClick={(e) => { e.stopPropagation(); toast('Starred — pinned to your shortcuts', 'star'); }}
          >
            <span className="msr xs">star</span>
          </span>
        </span>
      </div>
      {hasKids && (
        <div className={'kids' + (open ? '' : ' hid')}>
          {node.kids!.map(normKid).map((k) => (
            <TreeRow key={k.id} node={k} wsId={wsId} activeId={activeId} expanded={expanded} onToggle={onToggle} />
          ))}
        </div>
      )}
    </>
  );
}

/* ---- the sidebar itself ------------------------------------- */

/* drag-resize limits — ported 1:1 from the prototype's GRIP block:
   dragging between 56–280px; below 72px the sidebar folds into an
   icon rail (labels hide, icons centre); double-click resets it. */
const GRIP = { min: 56, max: 280, rail: 72 };

export function Sidebar({ ws, tree, activePageId, homePath, contextName, subspaceMode, subspaceId }: Props) {
  const navigate = useNavigate();
  const [dropOpen, setDropOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [rail, setRail] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => parentIds(tree, new Set()));
  const sbRef = useRef<HTMLElement>(null);

  /* drag state lives in a ref (mousemove must not re-render);
     `rail` is state so React re-renders the fold exactly when the
     72px threshold is crossed — never mid-drag per pixel. */
  const drag = useRef({ on: false, sx: 0, sw: 280 });
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!drag.current.on || !sbRef.current) return;
      const w = Math.round(Math.min(GRIP.max, Math.max(GRIP.min, drag.current.sw + (e.clientX - drag.current.sx))));
      sbRef.current.style.width = w + 'px';
      setRail(w < GRIP.rail);
    };
    const onUp = () => {
      if (!drag.current.on) return;
      drag.current.on = false;
      document.body.classList.remove('col-resizing');
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.classList.remove('col-resizing');
    };
  }, []);

  const startDrag = (e: React.MouseEvent) => {
    drag.current = { on: true, sx: e.clientX, sw: sbRef.current?.getBoundingClientRect().width ?? 280 };
    document.body.classList.add('col-resizing'); // kills text selection while dragging
    e.preventDefault();
  };
  const resetWidth = () => {
    if (sbRef.current) sbRef.current.style.width = '';
    setRail(false);
  };


  /* expansion survives tree updates (renames, new pages): only ADD newly
     discovered parents, never reset — matches the prototype's ensureExp.
     The ref is the durable source of truth; the state just mirrors it. */
  const expandedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    parentIds(tree, expandedRef.current);
    /* the open page's ancestors are always expanded — otherwise the
       highlighted row would sit inside a collapsed branch */
    if (activePageId) ancestorsOf(activePageId, tree).forEach((a) => expandedRef.current.add(a));
    setExpanded(new Set(expandedRef.current));
  }, [tree, activePageId]);

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      expandedRef.current = next; // keep ref in sync so collapses survive refetches
      return next;
    });
  };

  return (
    <>
      <aside className={'sidebar' + (collapsed ? ' hide' : '') + (rail ? ' rail' : '')} ref={sbRef}>
        {/* workspace header + switch menu */}
        <div className="ws-head" title={ws.n} onClick={() => setDropOpen((v) => !v)}>
          <div className={'ws-avatar ' + ws.c}>
            <span className="msr">{ws.ic}</span>
          </div>
          <div className="ws-title">
            <b>{contextName ?? ws.n}</b>
            {contextName && <small>in {ws.n}</small>}
          </div>
          <button
            className="star"
            data-tip="Star"
            onClick={(e) => { e.stopPropagation(); toast(`Starred ${ws.n}`, 'star'); }}
          >
            <span className="msr">star</span>
          </button>
          {dropOpen && (
            <>
              <div className="pop-backdrop" onClick={(e) => { e.stopPropagation(); setDropOpen(false); }} />
              <div className="ws-drop open" onClick={(e) => e.stopPropagation()}>
                {subspaceMode ? (
                  <SubspaceMenu
                    ws={ws}
                    currentSubspaceId={subspaceId}
                    onDone={() => setDropOpen(false)}
                  />
                ) : (
                  <WorkspaceMenu
                    currentWsId={ws.id}
                    onDone={() => setDropOpen(false)}
                  />
                )}
              </div>
            </>
          )}
        </div>

        {/* quick nav — Home is highlighted only when no page is open
            (prototype: $('#navHome').classList.toggle('active', state.page==null)) */}
        <nav className="wsnav">
          <button
            className={'wsnav-row' + (activePageId ? '' : ' active')}
            title="Workspace home"
            onClick={() => navigate(homePath ?? `/w/${ws.id}`)}
          >
            <span className="msr">home</span><span className="wn-t">Home</span>
          </button>
        </nav>

        {/* page tree header */}
        <div className="side-h">
          <span>Page tree</span>
          <span className="sh-r">
            <span
              className="mini"
              data-tip="Filters"
              onClick={() => toast('Tree filters — Phase 2', 'filter_list')}
            >
              <span className="msr xs">filter_list</span>
            </span>
            <span
              className="mini"
              data-tip="Collapse / expand all"
              onClick={() => {
                const all = parentIds(tree, new Set());
                const next = expanded.size > 0 ? new Set<string>() : all;
                expandedRef.current = next;
                setExpanded(new Set(next));
              }}
            >
              <span className="msr xs">unfold_less</span>
            </span>
          </span>
        </div>

        {/* the tree */}
        <div className="tree">
          {tree.map((n) => (
            <TreeRow key={n.id} node={n} wsId={ws.id} activeId={activePageId} expanded={expanded} onToggle={toggle} />
          ))}
        </div>

        {/* footer */}
        <div className="side-foot">
          <SidebarAddPage wsId={ws.id} />
          <button
            className="icon-btn"
            data-tip="Collapse sidebar"
            onClick={() => setCollapsed(true)}
          >
            <span className="msr">left_panel_close</span>
          </button>
        </div>

        {/* drag grip — the prototype appends this INSIDE the sidebar
            (its .sidebar is position: relative, so right: -3px makes the
            grip sit ON the sidebar/main boundary). Hidden automatically
            while collapsed: the aside is display: none then. */}
        <div
          className="side-grip"
          title="Drag to resize · double-click to reset"
          onMouseDown={startDrag}
          onDoubleClick={resetWidth}
        />
      </aside>

      {/* rail shown while collapsed */}
      <div className={'side-exp' + (collapsed ? ' on' : '')}>
        <button className="icon-btn" data-tip="Expand sidebar" onClick={() => setCollapsed(false)}>
          <span className="msr">left_panel_open</span>
        </button>
      </div>
    </>
  );
}

/** Footer "Add page" — always creates at TOP LEVEL of the workspace
    (the topbar Create button and the tab-strip + are the contextual
    ones — they create under the page you're viewing). */
function SidebarAddPage({ wsId }: { wsId: string }) {
  const { createNotePage } = useSubspacePageCreation();
  return (
    <button className="sfoot-btn" onClick={() => createNotePage(wsId, null)}>
      <span className="msr">add</span><span className="sf-t">Add page</span>
    </button>
  );
}
