/* ───────────────────────────────────────────────────────────────────────────
 * uiStore — client-only UI state that must survive route changes but does
 * NOT come from the server: open tabs, active tab, sidebar width, expanded
 * tree nodes. Server data (workspaces, pages, content) lives in TanStack
 * Query, never here. Zustand = one tiny store, no provider needed.
 * ─────────────────────────────────────────────────────────────────────────── */

import { create } from "zustand";
import type { Page } from "../types";

export interface Tab {
  pageId: string;
  title: string;
  pageType: Page["page_type"];
}

interface UiState {
  tabs: Tab[];
  activePageId: string | null;
  sidebarWidth: number;
  expanded: Record<string, boolean>;

  openTab: (page: Page) => void;
  activateTab: (pageId: string) => void;
  closeTab: (pageId: string) => void;
  /** Switching workspaces clears the tabs (prototype v0.4 behaviour). */
  clearTabs: () => void;
  renameTab: (pageId: string, title: string) => void;
  setSidebarWidth: (w: number) => void;
  toggleExpanded: (pageId: string) => void;
  expand: (pageId: string) => void;
}

export const SIDEBAR_MIN = 200;
export const SIDEBAR_MAX = 480;

export const useUiStore = create<UiState>()((set, get) => ({
  tabs: [],
  activePageId: null,
  sidebarWidth: 280,
  expanded: { "p-dsa-1": true, "p-dsa-3": true, "p-de-2": true },

  openTab: (page) => {
    const { tabs } = get();
    const exists = tabs.some((t) => t.pageId === page.id);
    set({
      tabs: exists ? tabs : [...tabs, { pageId: page.id, title: page.title, pageType: page.page_type }],
      activePageId: page.id,
    });
  },

  activateTab: (pageId) => set({ activePageId: pageId }),

  closeTab: (pageId) => {
    const { tabs, activePageId } = get();
    const idx = tabs.findIndex((t) => t.pageId === pageId);
    if (idx < 0) return;
    const next = tabs.filter((t) => t.pageId !== pageId);
    let newActive = activePageId;
    if (activePageId === pageId) {
      const neighbour = next[Math.min(idx, next.length - 1)];
      newActive = neighbour ? neighbour.pageId : null;
    }
    set({ tabs: next, activePageId: newActive });
  },

  clearTabs: () => set({ tabs: [], activePageId: null }),

  renameTab: (pageId, title) =>
    set({ tabs: get().tabs.map((t) => (t.pageId === pageId ? { ...t, title } : t)) }),

  setSidebarWidth: (w) =>
    set({ sidebarWidth: Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, w)) }),

  toggleExpanded: (pageId) =>
    set({ expanded: { ...get().expanded, [pageId]: !get().expanded[pageId] } }),

  expand: (pageId) => set({ expanded: { ...get().expanded, [pageId]: true } }),
}));
