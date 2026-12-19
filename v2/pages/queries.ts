/* ===================================================
  queries.ts — data hooks for the pages feature.
  First hook: create an empty note page. The mutation owns the
  whole "add page" flow so CreateMenu / Sidebar / TabStrip all
  share one behavior:
    1. mockApi.createPage  → new page object + id
    2. tab store           → open a tab already in edit mode
    3. invalidate queries  → sidebar tree + counts refresh
    4. navigate           → URL becomes /w/:wsId/:pageId
  =================================================== */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createAppPage, createPage, deletePageIfEmpty, saveAppSettings } from '../../lib/mockApi';
import { PAGES } from '../../lib/mockData';
import { queryClient } from '../../lib/queryClient';
import { toast } from '../../lib/toast';
import { useAppForm } from './appFormStore';
import { flushSaver } from './contentSaver';
import { useTabs } from '../tabs/store';
import type { MicroAppEmbed } from '../../types';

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
  event handlers (not render), in WorkspaceView and PageView. */
export async function discardPageIfEmpty(pageId: string): Promise<boolean> {
  await flushSaver(pageId); // typed text still waiting to be saved must count before the page is judged empty
  const wsId = PAGES[pageId]?.ws; // read before the delete drops the row
  const gone = await deletePageIfEmpty(pageId);
  if (!gone || !wsId) return false;
  useTabs.getState().removeTab(pageId);
  queryClient.invalidateQueries({ queryKey: ['tree', wsId] });
  queryClient.invalidateQueries({ queryKey: ['workspaces'] });
  toast('Empty page discarded — no title or content, so it was not kept', 'undo');
  return true;
}

/* ---------- micro-app pages (0.10.0) ----------
  Same shape as useCreateNotePage, with two deliberate differences:
    • the tab opens in VIEW mode — an app page is born finished
      (the modal IS its creation step); there is no BlockNote
      session for apps, so 'editing' must stay false;
    • the page lands under ctx.parentId with a real title and a
      REGISTERED embed URL, so the "no empty pages" rule can never
      eat it (see pageIsEmpty's app branch). */
export function useCreateAppPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (vars: {
      wsId: string;
      parentId: string | null;
      n: string; app: MicroAppEmbed;
    }) => createAppPage(vars.wsId, vars.parentId, vars),
    onSuccess: ({ id }, vars) => {
      useTabs.getState().ensureOpen(id, vars.wsId); // view mode, clean dot
      qc.invalidateQueries({ queryKey: ['tree', vars.wsId] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      useAppForm.getState().close();
      navigate(`/w/${vars.wsId}/${id}`);
      toast(vars.app.kind === 'code' ? 'App created — running in a sandbox' : 'Micro-app registered — running sandboxed in its own origin', 'widgets');
    },
  });
}

/** PATCH an existing micro-app page's registration (the "App settings"
    modal in edit mode): title (= registry name) + embed metadata. The
    tab's dirty flag stays untouched — settings save in one shot and the
    iframe simply re-mounts with the fresh URL. */
export function useSaveAppSettings() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (vars: {
      pageId: string; wsId: string;
      n: string; app: MicroAppEmbed;
    }) => saveAppSettings(vars.pageId, vars),
    onSuccess: (_void, vars) => {
      qc.invalidateQueries({ queryKey: ['tree', vars.wsId] }); // re-renders headline + tree (title may have changed)
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      useAppForm.getState().close();
      toast('App settings saved', 'check_circle');
    },
  });
}