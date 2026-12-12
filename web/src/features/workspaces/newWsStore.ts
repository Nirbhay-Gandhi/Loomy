/* ============================================================
   newWsStore.ts — the open/closed state of the new-workspace
   modal. The modal is needed from several far-apart places (home
   page buttons, the workspace switcher dropdowns, the Create
   menu), so a tiny zustand store replaces prop-drilling — same
   pattern as the tab store. <NewWorkspaceForm/> (rendered once
   in App) listens; any component calls openNewWsForm().
   ============================================================ */
import { create } from 'zustand';

interface NewWsFormState {
  open: boolean;
  openNewWsForm: () => void;
  close: () => void;
}

export const useNewWsForm = create<NewWsFormState>((set) => ({
  open: false,
  openNewWsForm: () => set({ open: true }),
  close: () => set({ open: false }),
}));
