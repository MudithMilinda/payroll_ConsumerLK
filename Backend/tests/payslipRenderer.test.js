const test = require("node:test");
const assert = require("node:assert/strict");
const { renderPayslip } = require("../services/generated/payslipRenderer");

const payslip = { employeeId: "E123", employeeName: "Test Employee", month: "December", year: 2026, employee: { designation: "Manager" }, basicSalary: 50000, allowances: [], deductions: [], netPay: 50000 };

test("default WhatsApp payslip uses the View component and employee data", () => {
  const { markup, dimensions } = renderPayslip(payslip, { name: "Example" }, null);
  assert.match(markup, /Employee Pay Slip/);
  assert.match(markup, /Test Employee/);
  assert.match(markup, /Manager/);
  assert.deepEqual(dimensions, [210, 297]);
});

test("custom WhatsApp payslip uses the active design and its paper size", () => {
  const design = { paper: "A5", orientation: "portrait", items: [{ id: "name", type: "employeeName", text: "Employee", x: 0, y: 0, width: 80, height: 10, fontSize: 12 }] };
  const { markup, dimensions } = renderPayslip(payslip, {}, design);
  assert.match(markup, /Test Employee/);
  assert.match(markup, /payslip-design-paper/);
  assert.deepEqual(dimensions, [148, 210]);
});
