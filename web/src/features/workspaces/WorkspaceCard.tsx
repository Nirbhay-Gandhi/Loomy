/* ============================================================
   WorkspaceCard.tsx — one card in the home page grid.
   ============================================================ */
import type { Workspace } from '../../types';
import { toast } from '../../lib/toast';

interface Props {
  ws: Workspace;
  onEnterWs: (id: string) => void;
}

export function WorkspaceCard({ ws, onEnterWs }: Props) {
  return (
    <button className="ws-card" onClick={() => onEnterWs(ws.id)}>
      <div className="ws-top">
        <div className={'ws-ico ' + ws.c}>
          <span className="msr">{ws.ic}</span>
        </div>
        <div className="ws-name">{ws.n}</div>
        <div className="ws-actions">
          <span
            className="mini"
            data-tip="Star"
            onClick={(e) => { e.stopPropagation(); toast(`Starred ${ws.n}`, 'star'); }}
          >
            <span className="msr xs">star</span>
          </span>
          <span
            className="mini"
            data-tip="More"
            onClick={(e) => { e.stopPropagation(); toast('Workspace menu — next iteration', 'more_horiz'); }}
          >
            <span className="msr xs">more_horiz</span>
          </span>
        </div>
      </div>

      <div className="ws-desc">{ws.desc}</div>

      <div className="ws-meta">updated {ws.upd || 'recently'}</div>
    </button>
  );
}
