export interface DraftHistory {
  original: string;
  code: string;
  past: string[];
  future: string[];
  group?: string;
  time?: number;
}

export function initialHistory(code: string): DraftHistory {
  return { original: code, code, past: [], future: [] };
}

function push(stack: string[], value: string) {
  const next = [...stack.slice(-49), value];
  let size = value.length;
  for (let i = next.length - 2; i >= 0; i--) {
    size += next[i].length;
    if (size > 3_000_000) return next.slice(i + 1);
  }
  return next;
}

export function changeDraft(state: DraftHistory, code: string, group?: string, time = Date.now()): DraftHistory {
  if (code === state.code) return state;
  const merge = group && state.group === group && time - (state.time ?? 0) < 650;
  return {
    original: state.original, code, group, time,
    past: merge ? state.past : push(state.past, state.code),
    future: [],
  };
}

export function stepDraft(state: DraftHistory, backwards: boolean): DraftHistory {
  const from = backwards ? state.past : state.future;
  if (!from.length) return state;
  return {
    original: state.original, code: from[from.length - 1],
    past: backwards ? from.slice(0, -1) : push(state.past, state.code),
    future: backwards ? push(state.future, state.code) : from.slice(0, -1),
  };
}
