import { createHistory, payslipHistoryReducer } from "./payslipHistory";

test("undo and redo edits and clear redo after a new change", () => {
  let state = createHistory({ x: 1 });
  state = payslipHistoryReducer(state, { type: "change", value: { x: 2 } });
  state = payslipHistoryReducer(state, { type: "undo" });
  expect(state.present.x).toBe(1);
  state = payslipHistoryReducer(state, { type: "redo" });
  expect(state.present.x).toBe(2);
  state = payslipHistoryReducer(state, { type: "undo" });
  state = payslipHistoryReducer(state, { type: "change", value: { x: 3 } });
  expect(state.future).toHaveLength(0);
});

test("a drag with multiple moves is one undoable change", () => {
  let state = createHistory({ x: 1 });
  state = payslipHistoryReducer(state, { type: "begin" });
  state = payslipHistoryReducer(state, { type: "change", value: { x: 2 } });
  state = payslipHistoryReducer(state, { type: "change", value: { x: 3 } });
  state = payslipHistoryReducer(state, { type: "end" });
  expect(state.past).toHaveLength(1);
  state = payslipHistoryReducer(state, { type: "undo" });
  expect(state.present.x).toBe(1);
  state = payslipHistoryReducer(state, { type: "redo" });
  expect(state.present.x).toBe(3);
});

test("design names participate in history and reset clears previous history", () => {
  let state = createHistory({ x: 1 }, "Original");
  state = payslipHistoryReducer(state, { type: "rename", name: "Updated" });
  state = payslipHistoryReducer(state, { type: "undo" });
  expect(state.name).toBe("Original");
  state = payslipHistoryReducer(state, { type: "redo" });
  expect(state.name).toBe("Updated");
  state = payslipHistoryReducer(state, { type: "reset", design: { x: 9 }, name: "Other" });
  expect(state.past).toHaveLength(0);
  expect(state.name).toBe("Other");
});
