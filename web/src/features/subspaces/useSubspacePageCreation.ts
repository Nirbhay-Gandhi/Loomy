/* ============================================================
   useSubspacePageCreation — one entry point for note/app/pdf creation.
   No destination picker: a child inherits its parent page's subspace;
   top-level creation uses the subspace in the URL (General otherwise).
   ============================================================ */
import { useMatch } from 'react-router-dom';
import { useCreateNotePage } from '../pages/queries';
import { useAppForm } from '../pages/appFormStore';
import { GENERAL_SUBSPACE_ID, getPageSubspaceId, getSubspace } from '../../lib/subspaces';

export function useSubspacePageCreation() {
  const subspaceMatch = useMatch('/w/:wsId/s/:subspaceId');
  const routeSubspaceId = subspaceMatch?.params.subspaceId;
  const createNote = useCreateNotePage();
  const openNewApp = useAppForm((s) => s.openNewApp);
  const openNewPdf = useAppForm((s) => s.openNewPdf);

  const destinationFor = (wsId: string, parentId: string | null): string => {
    if (parentId) return getPageSubspaceId(wsId, parentId);
    if (routeSubspaceId && getSubspace(wsId, routeSubspaceId)) return routeSubspaceId;
    return GENERAL_SUBSPACE_ID;
  };

  const createNotePage = (wsId: string, parentId: string | null) => {
    createNote.mutate({ wsId, parentId, subspaceId: destinationFor(wsId, parentId) });
  };

  const createAppPage = (wsId: string, parentId: string | null) => {
    openNewApp(wsId, parentId, destinationFor(wsId, parentId));
  };

  const createPdfPage = (wsId: string, parentId: string | null) => {
    openNewPdf(wsId, parentId, destinationFor(wsId, parentId));
  };

  return {
    createNotePage,
    createAppPage,
    createPdfPage,
    notePending: createNote.isPending,
  };
}
