/* State of the two trash dialogs (0.24.0): "delete this page?" and "the trash of this workspace". */
import { create } from 'zustand';

interface TrashState {
  deletePageId: string | null;
  trashWsId: string | null;
  askDelete: (pageId: string) => void;
  closeDelete: () => void;
  openTrash: (wsId: string) => void;
  closeTrash: () => void;
}

export const useTrashUi = create<TrashState>((set) => ({
  deletePageId: null,
  trashWsId: null,
  askDelete: (pageId) => set({ deletePageId: pageId }),
  closeDelete: () => set({ deletePageId: null }),
  openTrash: (wsId) => set({ trashWsId: wsId }),
  closeTrash: () => set({ trashWsId: null }),
}));