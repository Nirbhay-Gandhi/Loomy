/* ============================================================
   SubspacesHome.tsx — parent workspace Home AFTER the first
   explicit subspace. Mirrors WorkspacesHome: hero/search, grouped
   workspace cards, and a dashed New subspace card. No sidebar,
   Pages or Recent Activity (WorkspaceView owns that).
   ============================================================ */
import { Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import { HOME_GROUPS } from '../../lib/mockData';
import { toast } from '../../lib/toast';
import type { Workspace } from '../../types';
import { generalSubspace, subspacePath, useSubspaces, type Subspace } from '../../lib/subspaces';
import { WorkspaceCard } from '../workspaces/WorkspaceCard';
import { useSubspaceUi } from './subspaceUiStore';

export function SubspacesHome({ ws }: { ws: Workspace }) {
  const navigate = useNavigate();
  const explicit = useSubspaces(ws.id);
  const openNewSubspace = useSubspaceUi((s) => s.openNewSubspace);
  const all = [generalSubspace(ws.id), ...explicit];
  const asWorkspace = (space: Subspace): Workspace => ({
    id: space.id,
    n: space.name,
    ic: space.ic,
    c: space.c,
    grp: space.grp,
    upd: space.upd,
    when: space.createdAt,
    desc: space.desc,
    wel: '',
  });

  /* Same grouping behavior as WorkspacesHome. */
  const known = HOME_GROUPS.filter((g) => all.some((space) => space.grp === g));
  const others = [...new Set(all.map((space) => space.grp).filter((g) => !HOME_GROUPS.includes(g)))];
  const groups = [...known, ...others]
    .map((g) => [g, all.filter((space) => space.grp === g)] as const)
    .filter(([, list]) => list.length > 0);

  return (
    <div className="home-in">
      <div className="home-head">
        <div>
          <h1>{ws.n}</h1>
          <div className="hh-sub">Choose a subspace.</div>
        </div>
      </div>

      <div className="home-search">
        <span className="msr">search</span>
        <input
          placeholder="Search subspaces…"
          onKeyDown={(e) => {
            if (e.key === 'Enter') toast('Subspace search — next iteration', 'search');
          }}
        />
        <span className="kbd">Ctrl K</span>
      </div>

      {groups.map(([group, list], gi) => (
        <Fragment key={group}>
          <div className="group-h">{group}</div>
          <div className="ws-grid">
            {list.map((space) => (
              <WorkspaceCard
                key={space.id}
                ws={asWorkspace(space)}
                onEnterWs={(id) => navigate(subspacePath(ws.id, id))}
              />
            ))}
            {gi === groups.length - 1 && (
              <button className="new-card" onClick={() => openNewSubspace(ws.id)}>
                <span className="msr">add</span>New subspace
              </button>
            )}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
