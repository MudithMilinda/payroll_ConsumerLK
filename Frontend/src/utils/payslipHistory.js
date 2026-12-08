const LIMIT = 100;
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function createHistory(design, name = "") {
  return { present: design, name, past: [], future: [], gesture: null };
}
const snapshot = state => ({ design: state.present, name: state.name });

export function payslipHistoryReducer(state, action) {
  switch (action.type) {
    case "reset":
      return createHistory(action.design, action.name);
    case "begin":
      return state.gesture ? state : { ...state, gesture: snapshot(state) };
    case "end":
      if (!state.gesture) return state;
      return same(state.gesture, snapshot(state))
        ? { ...state, gesture: null }
        : { ...state, past: [...state.past, state.gesture].slice(-LIMIT), future: [], gesture: null };
    case "change": {
      const next = typeof action.value === "function" ? action.value(state.present) : action.value;
      if (same(next, state.present)) return state;
      if (state.gesture) return { ...state, present: next };
      return { ...state, present: next, past: [...state.past, snapshot(state)].slice(-LIMIT), future: [] };
    }
    case "rename":
      if (action.name === state.name) return state;
      return { ...state, name: action.name, past: [...state.past, snapshot(state)].slice(-LIMIT), future: [] };
    case "undo":
      if (state.gesture || !state.past.length) return state;
      return { ...state, present: state.past[state.past.length - 1].design, name: state.past[state.past.length - 1].name, past: state.past.slice(0, -1), future: [snapshot(state), ...state.future] };
    case "redo":
      if (state.gesture || !state.future.length) return state;
      return { ...state, present: state.future[0].design, name: state.future[0].name, past: [...state.past, snapshot(state)].slice(-LIMIT), future: state.future.slice(1) };
    default:
      return state;
  }
}
