import { sheetLayout } from "./payslipSheet";

test("rejects layouts that would require shrinking payslips", () => {
  const layout = sheetLayout(210, 297, 1, 2, 148, 210);
  expect(layout.slotWidth).toBe(210);
  expect(layout.slotHeight).toBe(148.5);
  expect(layout.fits).toBe(false);
});

test("fits exact-size slips and accounts for sheet margins and gaps", () => {
  expect(sheetLayout(210, 297, 1, 2, 210, 148).fits).toBe(true);
  expect(sheetLayout(210, 297, 1, 2, 210, 148, 5, 3).fits).toBe(false);
});
