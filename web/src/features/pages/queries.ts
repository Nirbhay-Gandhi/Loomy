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
import { createAppPage, createPage, createPdfPage, deletePageIfEmpty, saveAppSettings } from '../../lib/mockApi';
import { createFileAppPage, saveAppFiles, saveAppSettingsWithFiles } from '../../lib/appFilesApi';
import { starterAppFiles } from '../../lib/appFiles';
import type { AppFile, AppSource, PdfEmbed } from '../../types';
import { PAGES } from '../../lib/mockData';
import { queryClient } from '../../lib/queryClient';
import { toast } from '../../lib/toast';
import { assignPageToSubspace, GENERAL_SUBSPACE_ID } from '../../lib/subspaces';
import { useAppForm } from './appFormStore';
import { useTabs } from '../tabs/store';

export function useCreateNotePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (vars: { wsId: string; parentId: string | null; subspaceId?: string }) => createPage(vars.wsId, vars.parentId),
    onSuccess: ({ id }, vars) => {
      assignPageToSubspace(vars.wsId, id, vars.subspaceId ?? GENERAL_SUBSPACE_ID);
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
  const row = PAGES[pageId];
  /* Unlike mockApi.pageIsEmpty (kept untouched by design), a file-based
     micro-app carries its content in `files` even when its title happens
     to be "Untitled" and `url` is empty — never discard one as a shell.
     Similarly, a PDF page with an embedded file is never empty. */
  if (row?.ty === 'app' && (row.app?.source === 'files' || (row.app?.files?.length ?? 0) > 0)) {
    return false;
  }
  if (row?.ty === 'pdf' && row.pdf?.fileBase64) {
    return false;
  }
  const wsId = row?.ws; // read before the delete drops the row
  const gone = await deletePageIfEmpty(pageId);
  if (!gone || !wsId) return false;
  useTabs.getState().removeTab(pageId);
  queryClient.invalidateQueries({ queryKey: ['tree', wsId] });
  queryClient.invalidateQueries({ queryKey: ['workspaces'] });
  toast('Empty page discarded — no title or content, so it was not kept', 'undo');
  return true;
}

/* ---------- micro-app pages (0.10.0 + file-based apps) ----------
   Same shape as useCreateNotePage, with two deliberate differences:
     • the tab opens in VIEW mode — an app page is born finished
       (the modal IS its creation step); there is no BlockNote
       session for apps, so `editing` must stay false;
     • the page lands under ctx.parentId with a real title and a
       REGISTERED source (hosted URL, or starter files for the
       in-page file sandbox), so the "no empty pages" rule can never
       eat it. URL-based creation keeps calling the untouched
       mockApi.createAppPage; file-based creation goes through
       appFilesApi.createFileAppPage and opens App files immediately. */
export interface CreateAppVars {
  wsId: string;
  parentId: string | null;
  source?: AppSource;
  n: string;
  url?: string;
  desc: string;
  host: string;
  store: string;
  /** Destination subspace; omitted = implicit General. */
  subspaceId?: string;
}

export function useCreateAppPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (vars: CreateAppVars) =>
      vars.source === 'files'
        ? createFileAppPage(vars.wsId, vars.parentId, {
            n: vars.n,
            desc: vars.desc,
            store: vars.store,
            files: starterAppFiles(),
            entry: 'index.html',
          })
        : createAppPage(vars.wsId, vars.parentId, {
            n: vars.n,
            url: vars.url ?? '',
            desc: vars.desc,
            host: vars.host,
            store: vars.store,
          }),
    onSuccess: ({ id }, vars) => {
      assignPageToSubspace(vars.wsId, id, vars.subspaceId ?? GENERAL_SUBSPACE_ID);
      useTabs.getState().ensureOpen(id, vars.wsId); // view mode, clean dot
      qc.invalidateQueries({ queryKey: ['tree', vars.wsId] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      useAppForm.getState().close();
      navigate(`/w/${vars.wsId}/${id}`);
      if (vars.source === 'files') {
        useAppForm.getState().openAppFiles(id);
        toast('Micro-app created — edit its files in the sandbox', 'code');
      } else {
        toast('Micro-app registered — running sandboxed in its own origin', 'widgets');
      }
    },
  });
}

/* ---------- PDF reader pages ----------
   Creates a PDF page with an embedded file (base64). The file is
   picked by the user in a modal before creation. The page opens in
   VIEW mode — there is no editor for PDF pages. */
export interface CreatePdfVars {
  wsId: string;
  parentId: string | null;
  n: string;
  pdf: PdfEmbed;
  subspaceId?: string;
}

export function useCreatePdfPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (vars: CreatePdfVars) =>
      createPdfPage(vars.wsId, vars.parentId, { n: vars.n, pdf: vars.pdf }),
    onSuccess: ({ id }, vars) => {
      assignPageToSubspace(vars.wsId, id, vars.subspaceId ?? GENERAL_SUBSPACE_ID);
      useTabs.getState().ensureOpen(id, vars.wsId); // view mode, clean dot
      qc.invalidateQueries({ queryKey: ['tree', vars.wsId] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      navigate(`/w/${vars.wsId}/${id}`);
      toast('PDF added — open to read and annotate', 'picture_as_pdf');
    },
  });
}

export interface SaveAppVars {
  pageId: string;
  wsId: string;
  n: string;
  source: AppSource;
  url: string;
  desc: string;
  host: string;
  store: string;
}

/** PATCH an existing micro-app page's registration (the "App settings"
    modal in edit mode): title (= registry name) + embed metadata. The
    tab's dirty flag stays untouched — settings save in one shot and the
    embed simply re-mounts with the fresh registration.

    Pure hosted apps keep using mockApi.saveAppSettings untouched;
    file-based apps (or apps with hidden embedded files) use the
    file-aware endpoint so `files` / `entry` are preserved. */
export function useSaveAppSettings() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (vars: SaveAppVars) => {
      const existing = PAGES[vars.pageId];
      const hasFiles = (existing?.app?.files?.length ?? 0) > 0;
      if (vars.source === 'files' || hasFiles) return saveAppSettingsWithFiles(vars.pageId, vars);
      return saveAppSettings(vars.pageId, {
        n: vars.n,
        url: vars.url,
        desc: vars.desc,
        host: vars.host,
        store: vars.store,
      });
    },
    onSuccess: (_void, vars) => {
      qc.invalidateQueries({ queryKey: ['tree', vars.wsId] }); // re-renders headline + tree (title may have changed)
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      useAppForm.getState().close();
      toast('App settings saved', 'check_circle');
    },
  });
}

/** PUT an app page's embedded files from the App files editor. Writes
    synchronously into PAGES (scheduleSave persists them) and nudges the
    tree query cache so PageView/AppView re-render with the fresh files. */
export function useSaveAppFiles() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (vars: { pageId: string; wsId: string; files: AppFile[]; entry?: string }) =>
      saveAppFiles(vars.pageId, vars.files, vars.entry),
    onSuccess: (_void, vars) => {
      qc.setQueryData(['tree', vars.wsId], (old: unknown) => (Array.isArray(old) ? [...old] : old));
      qc.invalidateQueries({ queryKey: ['tree', vars.wsId] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
    },
  });
}
