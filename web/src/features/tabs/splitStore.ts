/* ============================================================
   splitStore.ts — VS Code-style split editor (session only).
   The URL/main page is the LEFT editor; pageId here is the RIGHT
   editor. There is never a third pane.
   ============================================================ */
import { create } from 'zustand';

interface SplitEditorState {
  pageId: string | null;
  openSplit: (pageId: string) => void;
  closeSplit: () => void;
}

export const useSplitEditor = create<SplitEditorState>((set) => ({
  pageId: null,
  openSplit: (pageId) => set({ pageId }),
  closeSplit: () => set({ pageId: null }),
}));
