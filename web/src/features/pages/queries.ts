/* ============================================================
   queries.ts — data hooks for the pages feature.
   First hook: create an empty note page. The mutation owns the
   whole "add page" flow so CreateMenu / Sidebar / TabStrip all
   share one behavior:
     1. mockApi.createPage  → new page object + id
     2. tab store           → open a tab already in edit mode
     3. invalidate queries  → sidebar tree + counts refresh
     4. navigate            → URL becomes /w/:wsId/:pageId
   ============================================================ */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPage, deletePageIfEmpty } from '../../lib/mockApi';
import { PAGES } from '../../lib/mockData';
import { queryClient } from '../../lib/queryClient';
import { toast } from '../../lib/toast';
import { useTabs } from '../tabs/store';

export function useCreateNotePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (vars: { wsId: string; parentId: string | null }) => createPage(vars.wsId, vars.parentId),
    onSuccess: ({ id }, vars) => {
      // tab opens pre-marked dirty + editing, so PageView autofocuses the title
      useTabs.getState().ensureOpen(id, vars.wsId, { editing: true, dirty: true });
      qc.invalidateQueries({ queryKey: ['tree', vars.wsId] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      navigate(`/w/${vars.wsId}/${id}`);
      toast('New page — type to rename, Publish when done', 'description');
    },
  });
}

/* ---------- the "no empty pages" rule ----------
   Leaving an empty page (URL moved on, tab closed, workspace
   switched, Publish/Cancel with nothing typed) discards it: the
   page is deleted, its tab is dropped, the sidebar tree refreshes
   and a quiet toast explains the vanishing. Returns true only
   when the page was actually discarded, so callers can react.

   Plain function on purpose: it is called from effects and
   event handlers (not render), in WorkspaceView and EditorBar. */
export async function discardPageIfEmpty(pageId: string): Promise<boolean> {
  const wsId = PAGES[pageId]?.ws; // read before the delete drops the row
  const gone = await deletePageIfEmpty(pageId);
  if (!gone || !wsId) return false;
  useTabs.getState().removeTab(pageId);
  queryClient.invalidateQueries({ queryKey: ['tree', wsId] });
  queryClient.invalidateQueries({ queryKey: ['workspaces'] });
  toast('Empty page discarded — no title or content, so it was not kept', 'undo');
  return true;
}
