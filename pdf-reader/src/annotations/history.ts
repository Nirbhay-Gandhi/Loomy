/** A small, generic undo/redo reducer with preview support for pointer gestures. */

export const HISTORY_LIMIT = 100;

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
  | { type: 'redo' }
  | { type: 'reset'; value: T };

export function createHistory<T>(present: T): HistoryState<T> {
  return { past: [], present, future: [] };
}

function pushPast<T>(past: T[], value: T): T[] {
  return [...past, value].slice(-HISTORY_LIMIT);
}

export function historyReducer<T>(
  state: HistoryState<T>,
  action: HistoryAction<T>,
): HistoryState<T> {
  switch (action.type) {
    case 'commit':
      if (Object.is(action.next, state.present)) {
        return state;
      }
      return {
        past: pushPast(state.past, state.present),
        present: action.next,
        future: [],
      };

    case 'preview':
      if (Object.is(action.next, state.present)) {
        return state;
      }
      return { ...state, present: action.next };

    case 'finishPreview': {
      if (Object.is(action.base, state.present)) {
        return state;
      }
      return {
        past: pushPast(state.past, action.base),
        present: state.present,
        future: [],
      };
    }

    case 'undo': {
      if (state.past.length === 0) {
        return state;
      }
      const previous = state.past[state.past.length - 1] as T;
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, HISTORY_LIMIT),
      };
    }

    case 'redo': {
      if (state.future.length === 0) {
        return state;
      }
      const [next, ...rest] = state.future;
      return {
        past: pushPast(state.past, state.present),
        present: next as T,
        future: rest,
      };
    }

    case 'reset':
      return createHistory(action.value);
  }
}
