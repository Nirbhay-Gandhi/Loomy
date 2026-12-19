/* ============================================================
   history.ts — undo/redo history for annotations.
   Ported from the open-pdf-reader package.
   ============================================================ */

export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export type HistoryAction<T> =
  | { type: 'commit'; next: T }
  | { type: 'preview'; next: T }
  | { type: 'finishPreview'; base: T }
  | { type: 'undo' }
  | { type: 'redo' };

export function createHistory<T>(initial: T): HistoryState<T> {
  return { past: [], present: initial, future: [] };
}

export function historyReducer<T>(state: HistoryState<T>, action: HistoryAction<T>): HistoryState<T> {
  switch (action.type) {
    case 'commit': {
      return {
        past: [...state.past, state.present],
        present: action.next,
        future: [],
      };
    }
    case 'preview': {
      return {
        past: state.past,
        present: action.next,
        future: state.future,
      };
    }
    case 'finishPreview': {
      return {
        past: state.past,
        present: action.base,
        future: state.future,
      };
    }
    case 'undo': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const newPast = state.past.slice(0, -1);
      return {
        past: newPast,
        present: previous,
        future: [state.present, ...state.future],
      };
    }
    case 'redo': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const newFuture = state.future.slice(1);
      return {
        past: [...state.past, state.present],
        present: next,
        future: newFuture,
      };
    }
  }
}