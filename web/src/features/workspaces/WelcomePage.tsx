/* ============================================================
   WelcomePage.tsx — the page a workspace opens on.
   Green welcome panel + "Pages" cards (top-level tree nodes) +
   "Recent activity" list. Markup copied from the prototype's
   welcomeHTML(). Cards and recent rows navigate to /w/:wsId/:pageId.
   ============================================================ */
import { useNavigate } from 'react-router-dom';
import type { TreeNode, Workspace } from '../../types';
import { countApps, countPages, pageIcon, pageIconCls, PAGES } from '../../lib/mockData';

interface Props {
  ws: Workspace;
  tree: TreeNode[];
}

export function WelcomePage({ ws, tree }: Props) {
  const navigate = useNavigate();
  const cnt = countPages(ws.id);
  const apps = countApps(ws.id);

  /* top-level pages as cards */
  const cards = tree.map((n) => {
    const p = PAGES[n.id];
    if (!p) return null;
    const kids = n.kids?.length ?? 0;
    const sub = p.ty === 'app'
      ? 'Own storage container'
      : kids > 0
        ? `${kids} child page${kids > 1 ? 's' : ''}`
        : 'Note page';
    return (
      <button
        key={n.id}
        className="pcard"
        onClick={() => navigate(`/w/${ws.id}/${n.id}`)}
      >
        <span className={'msr pi ' + pageIconCls(p)}>{pageIcon(p)}</span>
        <span className="pt">
          <b>{p.t}</b>
          <small>{sub}</small>
        </span>
        <span className="msr go">chevron_right</span>
      </button>
    );
  });

  /* recently edited pages of THIS workspace */
  const recent = Object.entries(PAGES)
    .filter(([, p]) => p.ws === ws.id && p.recent)
    .map(([id, p]) => (
      <button
        key={p.t}
        className="rrow"
        onClick={() => navigate(`/w/${ws.id}/${id}`)}
      >
        <span className={'msr pi2 ' + pageIconCls(p)}>{pageIcon(p)}</span>
        <b>{p.t}</b>
        <small>You edited · {p.recent}</small>
      </button>
    ));

  return (
    <div className="doc">
      <div className="doc-headline">
        <h1 className="doc-title">Welcome to {ws.n}</h1>
        <div className="head-meta">
          <span className="head-by">
            <b>Created by You</b> on {ws.when} · {cnt} pages · {apps} app{apps === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="wel-panel">
        <span className="msr">check_circle</span>
        <div>
          <b className="wel-t">Welcome to your space!</b>
          {/* ws.wel comes from mock data and contains <b> tags.
              Real pages will be markdown, rendered safely later. */}
          <p dangerouslySetInnerHTML={{ __html: ws.wel }} />
          <p>
            Pages open as tabs — keep several open at once and switch like an editor.
            Note pages carry the file icon, micro-app pages the code icon. Use{' '}
            <b>Create</b> in the top bar to add a page or an app to this space.
          </p>
        </div>
      </div>

      <h2>Pages</h2>
      <div className="pagecards">{cards}</div>

      <h2>Recent activity</h2>
      <div className="recent-list">
        {recent.length > 0
          ? recent
          : <span style={{ color: 'var(--text-3)', fontSize: '12.5px' }}>No recent activity yet.</span>}
      </div>
    </div>
  );
}
