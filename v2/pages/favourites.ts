/*Favourite toggles for pages and workspaces (0.24.0). No toast: the filled star is the feedback */

import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useDataTick } from '../../lib/dataTick';
import { toggleFavouritePage, toggleFavouriteWorkspace } from '../../lib/mockApi';
import { PAGES } from '../../lib/mockData';

export function useToggleFavPage() {
    const qc = useQueryClient();
    const bump = useDataTick( (s) => s.bump );

    return useCallback((pageId: string) => {
        const ws = PAGES[pageId]?.ws;
        void toggleFavouritePage(pageId).then(() => {
            bump();
            if (ws) void qc.invalidateQueries({ queryKey: ['tree', ws] });
        });
    }, [qc, bump]);
}

export function useToggleFavWorkspace() {
    const qc = useQueryClient();
    const bump = useDataTick((S) => S.bump);

    return useCallback((wsId: string) => {
        void toggleFavouriteWorkspace(wsId).then(() => {
            bump();
            void qc.invalidateQueries({ queryKey: ['workspaces'] });
        });
    }, [qc, bump]);
}