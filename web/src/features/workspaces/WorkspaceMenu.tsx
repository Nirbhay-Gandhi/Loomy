/* ============================================================
   WorkspaceMenu.tsx — the workspace switcher list.
   Used in TWO places (top-bar dropdown + sidebar dropdown),
   exactly like the prototype's ddHTML() that filled both.
   Switching = navigate to /w/:id, going home = navigate to /
   — no callbacks needed from the parents anymore.
   ============================================================ */
import { useNavigate } from 'react-router-dom';
import { useWorkspaces } from './queries';
import { countApps, countPages } from '../../lib/mockData';
import { useNewWsForm } from './newWsStore';

interface Props {
  currentWsId: string | null;
  /** Call after any action so the parent can close its dropdown panel. */
  onDone: () => void;
}

export function WorkspaceMenu({ currentWsId, onDone }: Props) {
  const navigate = useNavigate();
  const { data: workspaces } = useWorkspaces();
  const openNewWs = useNewWsForm((s) => s.openNewWsForm);

  return (
    <>
      <button
        className="dd-item"
        onClick={() => { navigate('/workspaces'); onDone(); }}
      >
        <span className="msr">grid_view</span>
        <div>
          <span>All workspaces</span>
          <small>Home · recent pages &amp; apps</small>
        </div>
      </button>

      <div className="dd-div" />
      <div className="dd-g">Your workspaces</div>

      {workspaces &&
        Object.entries(workspaces).map(([id, w]) => {
          const cnt = countPages(id);
          const apps = countApps(id);
          const cur = currentWsId === id;
          return (
            <button
              key={id}
              className={'dd-item' + (cur ? ' cur' : '')}
              onClick={() => { navigate(`/w/${id}`); onDone(); }}
            >
              <span className={'ws-chip ' + w.c}>
                <span className="msr">{w.ic}</span>
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: 'block' }}>{w.n}</span>
                <small>{cnt} pages · {apps} app{apps === 1 ? '' : 's'}</small>
              </div>
              {cur && <span className="msr dd-check">check</span>}
            </button>
          );
        })}

      <div className="dd-div" />
      <button
        className="dd-item"
        onClick={() => { openNewWs(); onDone(); }}
      >
        <span className="msr">create_new_folder</span>
        <div>
          <span>New workspace</span>
          <small>Name, group, icon, color &amp; description</small>
        </div>
      </button>
    </>
  );
}
