/* Open/closed state of the Share dialog (0.31.0) opened from a page's ... menu -> Share. */

import { create } from 'zustand';

export const useShare = create<{pageId: string | null; open: (pageId: string) => void; close: () => void }>((set) => ({
    pageId: null,
    open: (pageId) => set({ pageId }),
    close: () => set({ pageId: null }),
}));