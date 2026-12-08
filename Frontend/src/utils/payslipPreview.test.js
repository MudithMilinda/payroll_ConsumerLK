import { fitPayslipScale } from "./payslipPreview";

test("scales wide paper to the available preview width without enlarging small paper", () => {
  expect(fitPayslipScale(210, 432)).toBeCloseTo(400 / (210 * 96 / 25.4));
  expect(fitPayslipScale(100, 1000)).toBe(1);
  expect(fitPayslipScale(0, 432)).toBe(1);
  expect(fitPayslipScale(210, 0)).toBe(1);
});
