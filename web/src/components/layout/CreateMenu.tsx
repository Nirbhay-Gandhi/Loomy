/* ============================================================
   CreateMenu.tsx — the Create split-button dropdown.
   "Page" and "App" are REAL and CONTEXT-AWARE: they create
   UNDER THE PAGE YOU'RE VIEWING (the page in the URL) and
   navigate to the result, which opens as a tab. On the workspace
   home (no page open) the new page lands at the workspace's top
   level, like the prototype's createNew(). "Workspace" opens the
   new-workspace modal.

   0.10.0 — "App" is real: it opens the New micro-app modal (thin
   registry per design doc §3.5: name, entry URL, hosting, storage
   + the Appendix B generation prompt helper). The app page opens
   in VIEW mode — its iframe is born registered.
   ============================================================ */
import { toast } from '../../lib/toast';
import { useSubspacePageCreation } from '../../features/subspaces/useSubspacePageCreation';
import { useWorkspaces } from '../../features/workspaces/queries';
import { useNewWsForm } from '../../features/workspaces/newWsStore';
import { useAppForm } from '../../features/pages/appFormStore';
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
  const { createNotePage, createAppPage } = useSubspacePageCreation();
  const openNewWs = useNewWsForm((s) => s.openNewWsForm);
  const openNewPdf = useAppForm((s) => s.openNewPdf);
  const wsName = wsId ? workspaces?.[wsId]?.n ?? null : null;
  const inWs = wsId !== null;
  /* where the new page will land: under the open page, or top level */
  const parentTitle = pageId ? PAGES[pageId]?.t ?? null : null;
  const where = inWs
    ? parentTitle
      ? `“${parentTitle}”`
      : `${wsName} — top level`
    : 'a workspace';

  /* no workspace open? Both create flows need one (prototype: createNew()
     refuses too) — toast and leave the dropdown open so the user can hop
     to Workspaces right away. */
  const needWs = () => toast('Open a workspace first — pick one under Workspaces', 'info');

  return (
    <>
      <div className="dd-g">{inWs ? `Create in ${wsName}` : 'Create'}</div>

      <button
        className="dd-item"
        onClick={() => {
          if (!wsId) { needWs(); return; }
          onDone();
          /* child of the open page — parentId null = workspace top level */
          createNotePage(wsId, pageId);
        }}
      >
        <span className="msr ic-file">description</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <span>Page</span>
          <small>{parentTitle ? `Under ${where} · opens in edit mode` : `Empty note under ${where} · opens in edit mode`}</small>
        </div>
      </button>

      <button
        className="dd-item"
        onClick={() => {
          if (!wsId) { needWs(); return; }
          onDone();
          /* 0.10.0 — the registration modal creates the app page itself */
          createAppPage(wsId, pageId);
        }}
      >
        <span className="msr" style={{ color: 'var(--link)' }}>widgets</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <span>App</span>
          <small>Micro-app under {where} · runs sandboxed in a tab</small>
        </div>
      </button>

      <button
        className="dd-item"
        onClick={() => {
          if (!wsId) { needWs(); return; }
          onDone();
          openNewPdf(wsId, pageId);
        }}
      >
        <span className="msr" style={{ color: 'var(--link)' }}>picture_as_pdf</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <span>PDF</span>
          <small>PDF reader under {where} · embedded PDF with annotations</small>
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
