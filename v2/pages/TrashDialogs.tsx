/* ===================================================
  TrashDialogs.tsx — soft delete of pages (0.24.0).
  • DeletePageDialog: "Move to trash?" — says how many sub-pages go along.
  • TrashDialog: the trash of one workspace — Restore / Delete forever /
    Empty trash. Pages are removed for good after TRASH_DAYS days.
  Both are mounted once in App and opened through useTrashUi.
  =================================================== */
import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
import { emptyTrash, listTrash, purgePage, restorePage, TRASH_DAYS, trashPage } from '../../lib/mockApi';
import { useDataTick } from '../../lib/dataTick';
import { pageIcon, pageIconCls, PAGES, TREES, WORKSPACES, normKid } from '../../lib/mockData';
import { toast } from '../../lib/toast';
import type { TreeNode } from '../../types';
import { useTabs } from '../tabs/store';
import { useTrashUi } from './trashStore';
import { Spinner } from '../../components/ui/Spinner';

function branchCount(nodes: (string | TreeNode)[], id: string): number {
  for (const raw of nodes) {
    const n = normKid(raw);
    if (n.id === id) {
      const count = (x: TreeNode): number => 1 + (x.kids ?? []).map(normKid).reduce((a, k) => a + count(k), 0);
      return count(n) - 1;
    }
    const f = n.kids ? branchCount(n.kids, id) : -1;
    if (f >= 0) return f;
  }
  return -1;
}

export function DeletePageDialog() {
  const id = useTrashUi((s) => s.deletePageId);
  const close = useTrashUi((s) => s.closeDelete);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const bump = useDataTick((s) => s.bump);
  const page = id ? PAGES[id] : undefined;

  const del = useMutation({
    mutationFn: () => trashPage(id!),
    onSuccess: ({ ids }) => {
      const ws = page!.ws;
      ids.forEach((x) => useTabs.getState().removeTab(x));
      void qc.invalidateQueries({ queryKey: ['tree', ws] });
      bump();
      close();
      if (ids.some((x) => pathname.includes('/' + x))) navigate(`/w/${ws}`, { replace: true });
      toast(`Moved to trash — you can restore it for ${TRASH_DAYS} days`, 'delete');
    },
  });

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !del.isPending) close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, close, del.isPending]);

  if (!id || !page) return null;
  const subs = Math.max(0, branchCount(TREES[page.ws] ?? [], id));
  return (
    <div className="veil on" onClick={(e) => { if (e.target === e.currentTarget && !del.isPending) close(); }}>
      <div className="modal" style={{ width: 430 }}>
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--bad)' }}>delete</span>
          <b>Move “{page.t || 'Untitled'}” to trash?</b>
          <button className="icon-btn" aria-label="Close" onClick={close} disabled={del.isPending}><span className="msr">close</span></button>
        </div>
        <p className="m-text">
          {subs > 0 ? <>The page and its <b>{subs} sub-page{subs === 1 ? '' : 's'}</b> will be moved to the trash. </> : 'The page will be moved to the trash. '}
          You can restore {subs > 0 ? 'them' : 'it'} from <b>View trash</b> in the workspace’s … menu for {TRASH_DAYS} days, after which {subs > 0 ? 'they are' : 'it is'} permanently deleted. 
        </p>
        <div className="m-act">
          <button className="btn-sub" type="button" disabled={del.isPending} onClick={close}>Cancel</button>
          <button className="btn-pri btn-danger" type="button" disabled={del.isPending} onClick={() => del.mutate()}>
            <span className="msr">delete</span>{del.isPending ? 'Moving…' : 'Move to trash'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function TrashDialog() {
  const wsId = useTrashUi((s) => s.trashWsId);
  const close = useTrashUi((s) => s.closeTrash);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const bump = useDataTick((s) => s.bump);
  const ws = wsId ? WORKSPACES[wsId] : undefined;
  const q = useQuery({ queryKey: ['trash', wsId], queryFn: () => listTrash(wsId!), enabled: !!wsId, staleTime: 0, gcTime: 0 });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['trash', wsId] });
    void qc.invalidateQueries({ queryKey: ['tree'] });
    bump();
  };
  const restore = useMutation({
    mutationFn: (id: string) => restorePage(id),
    onSuccess: ({ ws: to }, id) => {
      refresh();
      toast(`Restored “${PAGES[id]?.t || 'page'}”` + (to !== wsId ? ` to ${WORKSPACES[to]?.n}` : ''), 'restore_from_trash');
    },
    onError: (e) => toast((e as Error).message, 'error'),
  });
  const purge = useMutation({ mutationFn: (id: string) => purgePage(id), onSuccess: refresh });
  const empty = useMutation({ mutationFn: () => emptyTrash(wsId!), onSuccess: refresh });

  useEffect(() => {
    if (!wsId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wsId, close]);

  if (!wsId || !ws) return null;
  const items = q.data ?? [];
  return (
    <div className="veil on" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal" style={{ width: 520 }}>
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>delete</span>
          <b>Trash · {ws.n}</b>
          <button className="icon-btn" aria-label="Close" onClick={close}><span className="msr">close</span></button>
        </div>
        <div className="tr-note">Deleted pages stay here for {TRASH_DAYS} days, then are removed automatically.</div>
        {q.isLoading ? <div className="tr-empty"><Spinner /></div> : items.length === 0 ? (
          <div className="tr-empty"><span className="msr">delete_outline</span>The trash is empty</div>
        ) : (
          <div className="tr-list">
            {items.map((it) => (
              <div key={it.id} className="tr-row">
                <span className={'msr ' + pageIconCls({ ty: it.ty } as never)}>{pageIcon({ ty: it.ty } as never)}</span>
                <div className="tr-t">
                  <b>{it.t || 'Untitled'}</b>
                  <small>
                    Deleted {new Date(it.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {it.daysLeft} day{it.daysLeft === 1 ? '' : 's'} left
                    {it.subPages > 0 && ` · with ${it.subPages} sub-page${it.subPages === 1 ? '' : 's'}`}
                  </small>
                </div>
                <button className="btn-sub" type="button" disabled={restore.isPending} onClick={() => restore.mutate(it.id, { onSuccess: ({ ws: to }) => { if (to !== wsId) navigate(`/w/${to}`); } })}> 
                  <span className="msr">restore_from_trash</span>Restore
                </button>
                <button className="tr-x" type="button" aria-label="Delete forever" title="Delete forever" onClick={() => { if (window.confirm(`Delete “${it.t || 'Untitled'}” forever? This can't be undone`)) purge.mutate(it.id); }}> {/* — right edge cut off in photo, verify */}
                  <span className="msr">delete_forever</span>
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="m-act">
          {items.length > 0 && (
            <button className="btn-sub" type="button" style={{ marginRight: 'auto' }} onClick={() => { if (window.confirm('Delete everything in the trash forever?')) empty.mutate(); }}>
              <span className="msr">delete_forever</span>Empty trash
            </button>
          )}
          <button className="btn-pri" type="button" onClick={close}>Done</button>
        </div>
      </div>
    </div>
  );
}