/* ============================================================
   TabStrip.tsx — the VS Code-style multi-tab bar (34px).
   Markup copied from the prototype's #tabstrip. The ACTIVE tab
   comes from the URL (/w/:wsId/:pageId) — clicking a tab just
   navigates, so deep links, refresh and back/forward all work.
   Tab list itself is session state in the tab store.
   ============================================================ */
import { useParams, useNavigate } from 'react-router-dom';
import { useCreateNotePage } from '../pages/queries';
import { pageIcon, pageIconCls, PAGES, WORKSPACES } from '../../lib/mockData';
import { useTabs } from './store';

interface Props {
  wsId: string;
}

export function TabStrip({ wsId }: Props) {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const tabs = useTabs((s) => s.tabs);
  const closeOne = useTabs((s) => s.closeOne);
  const create = useCreateNotePage();

  /** Close a tab; if it was the open URL, land on the neighbour tab or workspace home. */
  const closeTab = (id: string) => {
    const next = closeOne(id);
    if (id === pageId) navigate(next ? `/w/${wsId}/${next}` : `/w/${wsId}`);
  };

  return (
    <div className={'tabstrip' + (tabs.length > 0 ? ' on' : '')}>
      <div className="tabs-scroll">
        {tabs.map((t) => {
          const p = PAGES[t.id];
          if (!p) return null;
          return (
            <div
              key={t.id}
              className={'mtab' + (t.id === pageId ? ' active' : '') + (t.dirty ? ' dirty' : '')}
              title={`${p.t} — ${WORKSPACES[p.ws]?.n ?? ''}`}
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/w/${t.ws}/${t.id}`)}
              onMouseDown={(e) => {
                if (e.button === 1) { e.preventDefault(); closeTab(t.id); } // middle-click
              }}
            >
              <span className={'msr ico ' + pageIconCls(p)}>{pageIcon(p)}</span>
              <span className="mt-title">{p.t}</span>
              <span className="mt-dot" />
              <button
                className="mt-close"
                data-tip="Close tab"
                aria-label="Close tab"
                onClick={(e) => { e.stopPropagation(); closeTab(t.id); }}
              >
                <span className="msr">close</span>
              </button>
            </div>
          );
        })}
      </div>
      <div className="tab-tools">
        {/* contextual, like the topbar Create: child of the open page,
            or top level when only the workspace home is open */}
        <button
          className="tt-btn"
          data-tip={pageId ? `New page under ${PAGES[pageId]?.t ?? 'this page'}` : 'New page in this workspace'}
          onClick={() => create.mutate({ wsId, parentId: pageId ?? null })}
        >
          <span className="msr">add</span>
        </button>
      </div>
    </div>
  );
}
