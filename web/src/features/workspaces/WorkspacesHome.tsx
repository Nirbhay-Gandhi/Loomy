/* ============================================================
   WorkspacesHome.tsx — the workspaces home page (first view).
   Hero + search + workspace cards grouped by Study/Career/Personal,
   rendered from the mock API through useWorkspaces().
   Markup copied from the prototype renderHome().
   ============================================================ */
import { Fragment } from 'react';
import { WorkspaceCard } from './WorkspaceCard';
import { useWorkspaces } from './queries';
import { countApps, countPages, HOME_GROUPS } from '../../lib/mockData';
import { toast } from '../../lib/toast';
import { useNewWsForm } from './newWsStore';

interface Props {
  onEnterWs: (id: string) => void;
}

export function WorkspacesHome({ onEnterWs }: Props) {
  const { data: workspaces, isLoading } = useWorkspaces();
  const openNewWs = useNewWsForm((s) => s.openNewWsForm);

  /* brief loading state (mock API has a 250 ms delay) */
  if (isLoading || !workspaces) return <div className="home-in" />;

  const all = Object.values(workspaces);
  const totP = all.reduce((a, w) => a + countPages(w.id), 0);
  const totA = all.reduce((a, w) => a + countApps(w.id), 0);

  /* group cards, drop empty groups — the three known groups in their
     fixed order first, then any unknown group in first-seen order (the
     create form only offers the three, but stay defensive). The last
     group also gets the dashed "New workspace" card, like the prototype. */
  const known = HOME_GROUPS.filter((g) => all.some((w) => w.grp === g));
  const others = [...new Set(all.map((w) => w.grp).filter((g) => !HOME_GROUPS.includes(g)))];
  const groups = [...known, ...others]
    .map((g) => [g, all.filter((w) => w.grp === g)] as const)
    .filter(([, list]) => list.length > 0);

  return (
    <div className="home-in">
      <div className="home-head">
        <div>
          <h1>Workspaces</h1>
          <div className="hh-sub">Good evening. Pick up where you left off.</div>
        </div>
        <div className="v-head-r">
          <span className="chip"><span className="msr">description</span>{totP} pages</span>
          <span className="chip"><span className="msr">code</span>{totA} apps</span>
          <button
            className="btn-pri"
            onClick={openNewWs}
          >
            <span className="msr">add</span>New workspace
          </button>
        </div>
      </div>

      <div className="home-search">
        <span className="msr">search</span>
        <input
          placeholder="Search workspaces, pages and apps…"
          onKeyDown={(e) => {
            if (e.key === 'Enter') toast('Full-text search — next iteration', 'search');
          }}
        />
        <span className="kbd">Ctrl K</span>
      </div>

      {groups.map(([group, list], gi) => (
        <Fragment key={group}>
          <div className="group-h">{group}</div>
          <div className="ws-grid">
            {list.map((w) => (
              <WorkspaceCard key={w.id} ws={w} onEnterWs={onEnterWs} />
            ))}
            {gi === groups.length - 1 && (
              <button className="new-card" onClick={openNewWs}>
                <span className="msr">add</span>New workspace
              </button>
            )}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
