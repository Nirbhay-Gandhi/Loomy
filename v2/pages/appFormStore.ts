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
}

interface AppFormState {
  ctx: AppFormCtx | null; // null = closed
  /** Open in create mode — from the Create menu. */
  openNewApp: (wsId: string, parentId: string | null) => void;
  /** Open in settings mode — from an app page's head actions. */
  openAppSettings: (pageId: string) => void;
  close: () => void;
}

export const useAppForm = create<AppFormState>((set) => ({
  ctx: null,
  openNewApp: (wsId, parentId) => set({ ctx: { mode: 'new', wsId, parentId } }),
  openAppSettings: (pageId) => set({ ctx: { mode: 'edit', pageId } }),
  close: () => set({ ctx: null }),
}));
