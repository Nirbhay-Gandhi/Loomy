/*The open/ close state of the 'Move Page' dialog (0.23.0) - opened from a page's ... menu */

import { create } from 'zustand';

interface MoveState {
    pageId: string | null;
    open: (pageId: string) => void;
    close: () => void;
}

export const useMovePage = create<MoveState>((Set) => ({
    pageId: null,
    open: (pageId) => set({ pageId }),
    close: () => set({ pageId: null }),
}));