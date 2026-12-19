/* ============================================================
   subspaceUiStore.ts — global "New subspace" modal state.
   Page/app/PDF creation is automatic (useSubspacePageCreation),
   so there is no destination-picker state anymore.
   ============================================================ */
import { create } from 'zustand';

interface SubspaceUiState {
  newSpaceWsId: string | null;
  openNewSubspace: (wsId: string) => void;
  closeNewSubspace: () => void;
}

export const useSubspaceUi = create<SubspaceUiState>((set) => ({
  newSpaceWsId: null,
  openNewSubspace: (wsId) => set({ newSpaceWsId: wsId }),
  closeNewSubspace: () => set({ newSpaceWsId: null }),
}));
