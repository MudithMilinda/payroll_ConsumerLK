import { resizeField, snapAxis } from "./payslipAlignment";

test("snaps the nearest edge or centre to another field", () => {
  const result = snapAxis(19.8, 10, [{ start: 30, length: 20 }], 1000);
  expect(result.position).toBe(20);
  expect(result.guide).toBe(30);
});

test("uses pixel distance and leaves distant fields unsnapped", () => {
  expect(snapAxis(20, 10, [{ start: 31, length: 20 }], 1000)).toEqual({ position: 20, guide: null });
  expect(snapAxis(20, 10, [{ start: 31, length: 20 }], 250)).toEqual({ position: 21, guide: 31 });
});

test("can disable snapping and never moves beyond the paper", () => {
  expect(snapAxis(19.6, 10, [{ start: 30, length: 20 }], 1000, true)).toEqual({ position: 19.6, guide: null });
  expect(snapAxis(150, 20, [], 1000).position).toBe(80);
});

test("field resizing follows pointer and scroll, respecting paper bounds", () => {
  const drag = { axis: "both", x: 10, y: 20, width: 30, height: 10, startX: 100, startY: 100, startScrollLeft: 0, startScrollTop: 0, paper: { width: 500, height: 1000 } };
  expect(resizeField(drag, 150, 150, 0, 50)).toEqual({ width: 40, height: 20 });
  expect(resizeField(drag, 900, -900, 0, 0)).toEqual({ width: 90, height: 2 });
  expect(resizeField({ ...drag, axis: "height" }, 150, 150, 0, 0)).toEqual({ height: 15 });
});

test("resizing changes only field size and leaves font size unchanged", () => {
  const drag = { axis: "width", x: 0, y: 0, width: 20, height: 10, fontSize: 12, startX: 0, startY: 0, startScrollLeft: 0, startScrollTop: 0, paper: { width: 500, height: 1000 } };
  expect(resizeField(drag, 100, 0, 0, 0)).toEqual({ width: 40 });
  expect(resizeField(drag, -1000, 0, 0, 0)).toEqual({ width: 5 });
});
