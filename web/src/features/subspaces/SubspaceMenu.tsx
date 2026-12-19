/* ============================================================
   SubspaceMenu.tsx — the sidebar workspace/subspace switcher.
   "All Subspaces" returns to parent Home; rows open each filtered
   subspace home, mirroring WorkspaceMenu's structure.
   ============================================================ */
import { useNavigate } from 'react-router-dom';
import type { Workspace } from '../../types';
import { generalSubspace, subspacePath, useSubspaces } from '../../lib/subspaces';

interface Props {
  ws: Workspace;
  currentSubspaceId?: string;
  onDone: () => void;
}

export function SubspaceMenu({ ws, currentSubspaceId, onDone }: Props) {
  const navigate = useNavigate();
  const explicit = useSubspaces(ws.id);
  const spaces = [generalSubspace(ws.id), ...explicit];

  return (
    <>
      <button className="dd-item" onClick={() => { navigate(`/w/${ws.id}`); onDone(); }}>
        <span className="msr">grid_view</span>
        <div>
          <span>All Subspaces</span>
          <small>in {ws.n}</small>
        </div>
      </button>

      <div className="dd-div" />
      <div className="dd-g">Subspaces</div>

      {spaces.map((space) => {
        const cur = currentSubspaceId === space.id;
        return (
          <button
            key={space.id}
            className={'dd-item' + (cur ? ' cur' : '')}
            onClick={() => { navigate(subspacePath(ws.id, space.id)); onDone(); }}
          >
            <span className={'ws-chip ' + space.c}>
              <span className="msr">{space.ic}</span>
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <span style={{ display: 'block' }}>{space.name}</span>
              {space.id === 'general' && <small>Default</small>}
            </div>
            {cur && <span className="msr dd-check">check</span>}
          </button>
        );
      })}
    </>
  );
}
