/* ============================================================
   CreateMenu.tsx — the Create split-button dropdown.
   "Page" is REAL and CONTEXT-AWARE: it creates an empty note page
   UNDER THE PAGE YOU'RE VIEWING (the page in the URL) and
   navigates to /w/:wsId/:newPageId, which opens it as a tab in
   edit mode. On the workspace home (no page open) the new page
   lands at the workspace's top level, like the prototype's
   createNew(). "Workspace" opens the new-workspace modal; App
   creation stays a stub for the micro-app iteration.
   ============================================================ */
import { toast } from '../../lib/toast';
import { useCreateNotePage } from '../../features/pages/queries';
import { useWorkspaces } from '../../features/workspaces/queries';
import { useNewWsForm } from '../../features/workspaces/newWsStore';
import { PAGES } from '../../lib/mockData';

interface Props {
  /** Current workspace id from the URL, or null when on the home view. */
  wsId: string | null;
  /** Page currently open in the URL — becomes the new page's parent.
      Null on the workspace home → the page is created at top level. */
  pageId: string | null;
  onDone: () => void;
}

export function CreateMenu({ wsId, pageId, onDone }: Props) {
  const { data: workspaces } = useWorkspaces();
  const create = useCreateNotePage();
  const openNewWs = useNewWsForm((s) => s.openNewWsForm);
  const wsName = wsId ? workspaces?.[wsId]?.n ?? null : null;
  const inWs = wsId !== null;
  /* where the new page will land: under the open page, or top level */
  const parentTitle = pageId ? PAGES[pageId]?.t ?? null : null;
  const where = inWs
    ? parentTitle
      ? `“${parentTitle}”`
      : `${wsName} — top level`
    : 'a workspace';
  const stub = (what: string) => toast(`${what} — next iteration`, 'schedule');

  return (
    <>
      <div className="dd-g">{inWs ? `Create in ${wsName}` : 'Create'}</div>

      <button
        className="dd-item"
        onClick={() => {
          if (!wsId) {
            /* prototype: createNew() refuses when no workspace is open */
            toast('Open a workspace first — pick one under Workspaces', 'info');
            return;
          }
          onDone();
          /* child of the open page — parentId null = workspace top level */
          create.mutate({ wsId, parentId: pageId });
        }}
      >
        <span className="msr ic-file">description</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <span>Page</span>
          <small>{parentTitle ? `Under ${where} · opens in edit mode` : `Empty note under ${where} · opens in edit mode`}</small>
        </div>
      </button>

      <button className="dd-item" onClick={() => { stub('App creation'); onDone(); }}>
        <span className="msr" style={{ color: 'var(--link)' }}>widgets</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <span>App</span>
          <small>Micro-app work area under {where}</small>
        </div>
      </button>

      <div className="dd-div" />
      <button className="dd-item" onClick={() => { openNewWs(); onDone(); }}>
        <span className="msr">create_new_folder</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <span>Workspace</span>
          <small>Name, group, icon, color &amp; description</small>
        </div>
      </button>
    </>
  );
}
