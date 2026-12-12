/* ============================================================
   queries.ts — data hooks for the workspaces feature.
   TanStack Query wraps our mock API and gives us loading /
   error / cached data for free. Components call these hooks and
   never fetch data themselves.
   ============================================================ */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { WorkspacesMap, WsColor } from '../../types';
import { createWorkspace, fetchWorkspaces, fetchWorkspaceTree } from '../../lib/mockApi';
import { toast } from '../../lib/toast';
import { useNewWsForm } from './newWsStore';

/** All workspaces — used by the home page and the top-bar dropdown. */
export function useWorkspaces() {
  return useQuery({ queryKey: ['workspaces'], queryFn: fetchWorkspaces });
}

/** The sidebar page tree of one workspace. Skipped while wsId is null.
    structuralSharing is off because tree rows read the live PAGES map
    (renames mutate pages without changing the tree shape) — we want
    every refetch to actually re-render the labels. */
export function useWorkspaceTree(wsId: string | null) {
  return useQuery({
    queryKey: ['tree', wsId],
    queryFn: () => fetchWorkspaceTree(wsId as string),
    enabled: wsId !== null,
    structuralSharing: false,
  });
}

/** POST /api/workspaces — the new-workspace form's submit.
    Owns the whole flow: mockApi.createWorkspace → invalidate the
    workspace list → close the modal → navigate into the fresh
    space (/w/:id, its welcome page) → toast. */
export function useCreateWorkspace() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (vars: { n: string; ic: string; c: WsColor; grp: string; desc: string }) =>
      createWorkspace(vars),
    onSuccess: ({ id, ws }, vars) => {
      /* Write the fresh workspace into the cache BEFORE navigating.
         invalidateQueries alone leaves a race window: the refetch takes
         ~250 ms, WorkspaceView mounts immediately, its reconciliation
         guard reads the OLD cached list (without the new workspace) and
         bounces the user back to /workspaces with a false "invalid link"
         toast. Seeding the cache closes the window; the invalidate below
         then just re-syncs in the background. */
      qc.setQueryData<WorkspacesMap>(['workspaces'], (old) => ({ ...(old ?? {}), [id]: ws }));
      useNewWsForm.getState().close();
      navigate(`/w/${id}`);
      void qc.invalidateQueries({ queryKey: ['workspaces'] });
      toast(`Workspace “${vars.n}” created — use Create to add your first page or app`, 'check_circle');
    },
  });
}
