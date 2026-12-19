/* ============================================================
   store.ts — the tab store (Zustand).
   Tabs are SESSION state, like VS Code / browser tabs: the URL
   only records which page is ACTIVE (/w/:ws/:pageId), while the
   list of open tabs lives here. That keeps URLs clean, stable
   and shareable — a deep link simply opens a new tab.

   Prototype behavior preserved (GLM_v4.html):
     • tabs are PER WORKSPACE — entering a workspace drops the
       other workspaces' tabs (pruneTo)
     • a new tab is inserted right of the active one, else last
     • closing falls back right → left → none (workspace home)
   ============================================================ */
import { create } from 'zustand';

/** One open tab. Flags drive the dirty dot, edit mode and the save chip. */
export interface Tab {
  id: string;      // page id (key into PAGES, and the URL segment)
  ws: string;      // workspace id the page belongs to
  dirty: boolean;  // unsaved changes → dot on the tab
  editing: boolean; // edit mode (title editable, editor bar visible)
  saved: boolean;  // save chip: false shows "Saving…", true "All changes saved"
  /** 0.9.1 — what the page looked like when THIS edit session started
      (title + body). Cancel restores it; Publish simply ends the session.
      Undefined while not editing, or during a new page's first session
      (nothing published yet to go back to — Cancel discards the page). */
  editSnap?: { body: string; t: string };
}

interface TabsState {
  tabs: Tab[];
  /** Which tab is active — kept in sync with the URL by WorkspaceView. */
  activeId: string | null;

  /** Drop every tab NOT belonging to wsId (prototype: tabs are per workspace). */
  pruneTo(wsId: string): void;
  /** Open a tab if not open yet; optional flags only apply when creating. */
  ensureOpen(id: string, ws: string, flags?: { editing?: boolean; dirty?: boolean }): void;
  /** Remove one tab; returns the id that should become active (right → left → null). */
  closeOne(id: string): string | null;
  /** Drop one tab silently — used when an empty page is auto-discarded.
      The URL has already moved on, so no neighbour hand-off is needed; the
      router sync in WorkspaceView keeps `activeId` pointed at the URL. */
  removeTab(id: string): void;
  /** Reorder tabs by moving a tab from one index to another. */
  reorderTabs(fromIndex: number, toIndex: number): void;
  setActive(id: string | null): void;
  /** 0.9.1 — remember what the page was when editing began (Cancel target). */
  setEditSnap(id: string, snap: { body: string; t: string }): void;
  setEditing(id: string, v: boolean): void;
  setDirty(id: string, v: boolean): void;
  setSaved(id: string, v: boolean): void;
}

export const useTabs = create<TabsState>((set, get) => ({
  tabs: [],
  activeId: null,

  pruneTo: (wsId) =>
    set((s) => {
      const tabs = s.tabs.filter((t) => t.ws === wsId);
      const kept = s.activeId != null && tabs.some((t) => t.id === s.activeId);
      return { tabs, activeId: kept ? s.activeId : null };
    }),

  ensureOpen: (id, ws, flags) =>
    set((s) => {
      if (s.tabs.some((t) => t.id === id)) return {}; // already open
      const tab: Tab = { id, ws, dirty: !!flags?.dirty, editing: !!flags?.editing, saved: true };
      const ai = s.tabs.findIndex((t) => t.id === s.activeId);
      const tabs =
        ai >= 0
          ? [...s.tabs.slice(0, ai + 1), tab, ...s.tabs.slice(ai + 1)] // right of active
          : [...s.tabs, tab];
      return { tabs };
    }),

  closeOne: (id) => {
    const s = get();
    const i = s.tabs.findIndex((t) => t.id === id);
    if (i < 0) return null;
    const next = s.tabs[i + 1]?.id ?? s.tabs[i - 1]?.id ?? null;
    set({
      tabs: s.tabs.filter((t) => t.id !== id),
      activeId: s.activeId === id ? next : s.activeId,
    });
    return next;
  },

  removeTab: (id) => set((s) => ({ tabs: s.tabs.filter((t) => t.id !== id) })),

  reorderTabs: (fromIndex, toIndex) =>
    set((s) => {
      if (fromIndex < 0 || fromIndex >= s.tabs.length || toIndex < 0 || toIndex >= s.tabs.length || fromIndex === toIndex) {
        return {};
      }
      const tabs = [...s.tabs];
      const [moved] = tabs.splice(fromIndex, 1);
      tabs.splice(toIndex, 0, moved);
      return { tabs };
    }),

  setActive: (id) => set((s) => (s.activeId === id ? {} : { activeId: id })),
  setEditSnap: (id, snap) =>
    set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, editSnap: snap } : t)) })),
  setEditing: (id, v) =>
    // leaving edit mode ends the session — its snapshot goes with it
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === id ? { ...t, editing: v, editSnap: v ? t.editSnap : undefined } : t)),
    })),
  setDirty: (id, v) =>
    set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, dirty: v } : t)) })),
  setSaved: (id, v) =>
    set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, saved: v } : t)) })),
}));
