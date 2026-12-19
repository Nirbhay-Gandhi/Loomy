/*
 * MovePageDialog.tsx — "Move page" (0.23.0).
 * Pick a workspace (one that holds pages) and, optionally, a page in
 * it to nest under; the page travels with all its sub-pages. Opened from
 * the ... menu of notes, PDFs and apps through useMovePage.
 */

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { movePage } from '../../lib/mockApi';
import { childrenOf, normKid, PAGES, TREES, WORKSPACES } from '../../lib/mockData';
import { toast } from '../../lib/toast';
import type { TreeNode } from '../../types';
import { useMovePage } from './moveStore';

interface Dest { id: string; label: string }

/** Workspaces that can hold pages: every one without sub-workspaces. */
function destinations(): Dest[] {
  const out: Dest[] = [];
  Object.values(WORKSPACES).filter((w) => !w.parent).forEach((w) => {
    const kids = childrenOf(w.id);
    if (kids.length === 0) out.push({ id: w.id, label: w.n });
    else kids.forEach((k) => out.push({ id: k.id, label: `${w.n} › ${k.n}` }));
  });
  return out;
}

/** The pages of a tree as indented rows, skipping the moved page's own branch. */
function rows(nodes: (string | TreeNode)[], skip: string, depth = 0): { id: string; depth: number }[] {
  return nodes.flatMap((raw) => {
    const n = normKid(raw);
    if (n.id === skip || !PAGES[n.id]) return [];
    return [{ id: n.id, depth }, ...rows(n.kids ?? [], skip, depth + 1)];
  });
}

export function MovePageDialog() {
  const pageId = useMovePage((s) => s.pageId);
  const close = useMovePage((s) => s.close);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const page = pageId ? PAGES[pageId] : undefined;
  const dests = useMemo(() => (pageId ? destinations() : []), [pageId]);
  const [ws, setWs] = useState('');
  const [parent, setParent] = useState<string | null>(null);

  useEffect(() => {
    if (!page) return;
    setWs(page.ws);
    setParent(null);
  }, [pageId]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = useMutation({
    mutationFn: () => movePage(pageId!, ws, parent),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tree'] });
      void qc.invalidateQueries({ queryKey: ['workspaces'] });
      toast(`Moved to ${dests.find((d) => d.id === ws)?.label ?? 'the workspace'}`, 'drive_file_move');
      const id = pageId!;
      close();
      navigate(`/w/${ws}/${id}`); // the page stays open, now in its new place
    },
  });

  useEffect(() => {
    if (!pageId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !move.isPending) close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pageId, close, move.isPending]);

  if (!pageId || !page) return null;

  const list = rows(TREES[ws] ?? [], pageId);
  const unchanged = ws === page.ws && (parent ?? '') === (parentOf(pageId, page.ws) ?? '');

  return (
    <div className="veil on" onClick={(e) => { if (e.target === e.currentTarget && !move.isPending) close(); }}>
      <div className="modal" style={{ width: 460 }}>
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>drive_file_move</span>
          <b>Move “{page.t || 'Untitled'}”</b>
          <button className="icon-btn" aria-label="Close" onClick={close} disabled={move.isPending}>
            <span className="msr">close</span>
          </button>
        </div>

        <div className="m-lbl">Workspace</div>
        <div className="m-field">
          <select value={ws} onChange={(e) => { setWs(e.target.value); setParent(null); }}>
            {dests.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </div>

        <div className="m-lbl">Place it</div>
        <div className="mv-tree" role="listbox">
          <button type="button" role="option" aria-selected={parent === null} className={'mv-row' + (parent === null ? ' on' : '')} onClick={() => setParent(null)}>
            <span className="msr">vertical_align_top</span>Top level
          </button>
          {list.map((r) => (
            <button
              key={r.id}
              type="button"
              role="option"
              aria-selected={parent === r.id}
              className={'mv-row' + (parent === r.id ? ' on' : '')}
              style={{ paddingLeft: 10 + (r.depth + 1) * 16 }}
              onClick={() => setParent(r.id)}
            >
              <span className="msr">subdirectory_arrow_right</span>
              <span className="mv-t">Under {PAGES[r.id].t || 'Untitled'}</span>
            </button>
          ))}
        </div>

        {move.error && <div className="m-hint err"><span className="msr xs">error</span>{(move.error as Error).message}</div>}

        <div className="m-act">
          <button className="btn-sub" type="button" disabled={move.isPending} onClick={close}>Cancel</button>
          <button className="btn-pri" type="button" disabled={move.isPending || unchanged} onClick={() => move.mutate()}>
            <span className="msr">drive_file_move</span>{move.isPending ? 'Moving…' : 'Move here'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The id of a page's parent in its workspace tree, or null at top level. */
function parentOf(pageId: string, ws: string): string | null {
  const walk = (nodes: (string | TreeNode)[], parent: string | null): string | null | undefined => {
    for (const raw of nodes) {
      const n = normKid(raw);
      if (n.id === pageId) return parent;
      const f = n.kids ? walk(n.kids, n.id) : undefined;
      if (f !== undefined) return f;
    }
    return undefined;
  };
  return walk(TREES[ws] ?? [], null) ?? null;
}