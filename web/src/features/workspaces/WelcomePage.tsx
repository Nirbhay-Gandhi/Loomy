/* ============================================================
   WelcomePage.tsx — the page a workspace opens on.
   Green welcome panel + "Pages" cards (top-level tree nodes) +
   "Recent activity" list. Markup copied from the prototype's
   welcomeHTML(). Cards and recent rows navigate to /w/:wsId/:pageId.
   ============================================================ */
import { useNavigate } from 'react-router-dom';
import type { TreeNode, Workspace } from '../../types';
import { normKid, pageIcon, pageIconCls, PAGES } from '../../lib/mockData';
import { appSource } from '../../lib/appFiles';

interface Props {
  ws: Workspace;
  tree: TreeNode[];
  /** Present on a filtered subspace home; absent for the original
      single-workspace home before any explicit subspace exists. */
  subspace?: { id: string; name: string };
}

export function WelcomePage({ ws, tree, subspace }: Props) {
  const navigate = useNavigate();

  /* top-level pages as cards */
  const cards = tree.map((n) => {
    const p = PAGES[n.id];
    if (!p) return null;
    const sub = p.ty === 'app'
      ? appSource(p.app) === 'files'
        ? 'In-page sandbox app'
        : 'Own storage container'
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

  /* recently edited pages of THIS workspace/subspace */
  const visibleIds = new Set<string>();
  const collect = (nodes: TreeNode[]) => nodes.forEach((n) => {
    visibleIds.add(n.id);
    if (n.kids?.length) collect(n.kids.map(normKid));
  });
  if (subspace) collect(tree);
  const recent = Object.entries(PAGES)
    .filter(([id, p]) => p.ws === ws.id && p.recent && (!subspace || visibleIds.has(id)))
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
        <h1 className="doc-title">{subspace ? subspace.name : `Welcome to ${ws.n}`}</h1>
        <div className="head-meta">
          <span className="head-by">
            {subspace ? <>{ws.n} · Subspace</> : <><b>Created by You</b> on {ws.when}</>}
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
