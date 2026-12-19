/* PageNotFound - shown in the pane when the URL names a page that does not exist
   (/w/:wsId/:pageId with an unknown id). Says so and links to the workspace the URL
   was in. Unknown WORKSPACES still redirect to /workspaces (WorkspaceView), and trashed
   pages keep their own toast + redirect. */
import { useNavigate } from 'react-router-dom';
import { useWorkspaces } from '../workspaces/queries';

export function PageNotFound({ wsId }: { wsId: string }) {
  const navigate = useNavigate();
  const wsName = useWorkspaces().data?.[wsId]?.n;
  return (
    <div className="pane-empty page-404">
      <span className="msr">find_in_page</span>
      <b>404 · This page does not exist</b>
      <span>It may have been deleted, or the link is wrong.</span>
      <a className="p404-link" onClick={() => navigate(`/w/${wsId}`)}>
        Go to {wsName ?? 'the workspace'}
      </a>
    </div>
  );
}