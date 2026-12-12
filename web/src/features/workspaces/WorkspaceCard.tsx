/* ============================================================
   WorkspaceCard.tsx — one card in the home page grid.
   ============================================================ */
import type { Workspace } from '../../types';
import { countApps, countPages } from '../../lib/mockData';
import { toast } from '../../lib/toast';

interface Props {
  ws: Workspace;
  onEnterWs: (id: string) => void;
}

export function WorkspaceCard({ ws, onEnterWs }: Props) {
  const cnt = countPages(ws.id);
  const ap = countApps(ws.id);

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

      <div className="ws-meta">
        <span className="msr">description</span>{cnt} page{cnt === 1 ? '' : 's'}
        <span className="sep2">·</span>
        <span className="msr" style={{ color: 'var(--link)' }}>code</span>{ap} app{ap === 1 ? '' : 's'}
        <span className="sep2">·</span>updated {ws.upd || 'recently'}
      </div>
    </button>
  );
}
