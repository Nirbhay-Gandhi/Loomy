/* ============================================================
   appFormStore.ts — the open/closed state of the "New app /
   App settings" modal (0.10.0). Same pattern as newWsStore: the
   form is needed from far-apart places (the Create menu opens it
   in NEW mode; an app page's "App settings" button opens it in
   EDIT mode), so a tiny zustand store replaces prop-drilling.
   <NewAppForm/> is rendered once in App and listens here.

   • NEW mode: ctx = { wsId, parentId } — the app page will be
     created there when the form is submitted (under the page
     you're viewing, or top level on the workspace home).
   • EDIT mode: ctx = { pageId } — the form pre-fills from that
     micro-app page and PATCHes its registration on submit.
   ============================================================ */
import { create } from 'zustand';

export interface AppFormCtx {
  mode: 'new' | 'edit';
  wsId?: string;
  parentId?: string | null;
  pageId?: string;
  /** Destination subspace for NEW pages (General when omitted). */
  subspaceId?: string;
}

interface AppFormState {
  ctx: AppFormCtx | null; // null = settings modal closed
  /** Page id whose "App files" editor is open (null = closed). Kept
      separate from the settings ctx so the two modals never fight. */
  filesPageId: string | null;
  /** PDF form context (null = PDF modal closed). */
  pdfCtx: { wsId: string; parentId: string | null; subspaceId?: string } | null;
  /** Open in create mode — from the Create menu. */
  openNewApp: (wsId: string, parentId: string | null, subspaceId?: string) => void;
  /** Open PDF form in create mode — from the Create menu. */
  openNewPdf: (wsId: string, parentId: string | null, subspaceId?: string) => void;
  /** Open in settings mode — from an app page's head actions. */
  openAppSettings: (pageId: string) => void;
  close: () => void;
  /** Close PDF form. */
  closePdf: () => void;
  /** Open the code/files editor for a file-based app page. */
  openAppFiles: (pageId: string) => void;
  closeAppFiles: () => void;
}

export const useAppForm = create<AppFormState>((set) => ({
  ctx: null,
  filesPageId: null,
  pdfCtx: null,
  openNewApp: (wsId, parentId, subspaceId) => set({ ctx: { mode: 'new', wsId, parentId, subspaceId } }),
  openNewPdf: (wsId, parentId, subspaceId) => set({ pdfCtx: { wsId, parentId, subspaceId } }),
  openAppSettings: (pageId) => set({ ctx: { mode: 'edit', pageId } }),
  close: () => set({ ctx: null }),
  closePdf: () => set({ pdfCtx: null }),
  openAppFiles: (pageId) => set({ filesPageId: pageId }),
  closeAppFiles: () => set({ filesPageId: null }),
}));
