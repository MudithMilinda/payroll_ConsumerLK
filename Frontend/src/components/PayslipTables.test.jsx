import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { CustomPayslipTable, EarningsPayslipTable, EarningsCellProperties, TableProperties, defaultTable } from "./PayslipTables";

test("custom table shows merged cells and employee values", () => {
  render(<CustomPayslipTable table={defaultTable()} valueFor={type => ({ period: "December 2026", employeeName: "Ajith Perera" }[type] || "")} />);
  expect(screen.getByText("December 2026").colSpan).toBe(4);
  expect(screen.getByText("Ajith Perera")).toBeTruthy();
});

test("selected fields generate label and value cells in their chosen column groups", () => {
  function Editor() {
    const [item, setItem] = React.useState({ table: defaultTable() });
    return <><TableProperties item={item} update={changes => setItem(current => ({ ...current, ...changes }))} /><CustomPayslipTable table={item.table} valueFor={key => ({ employeeName: "Ajith", designation: "Manager", period: "December 2026" }[key] || "")} /></>;
  }
  render(<Editor />);
  fireEvent.click(screen.getByLabelText("Employee name"));
  fireEvent.click(screen.getByLabelText("Designation"));
  fireEvent.change(screen.getByLabelText("Designation column group"), { target: { value: "2" } });
  fireEvent.click(screen.getByText("Replace table with selected fields"));
  const table = screen.getByRole("table");
  const rows = within(table).getAllByRole("row");
  expect(rows[0].cells[0].colSpan).toBe(4);
  expect(Array.from(rows[1].cells, cell => cell.textContent)).toEqual(["Employee name", "Ajith", "Designation", "Manager"]);
});

test("cells can span rows for a signature section", () => {
  const table = { rows: 2, columns: 2, borderColor: "#aaaaaa", headerColor: "#eeeeee", cells: [
    { row: 0, col: 0, span: 1, field: "text", text: "EPF" },
    { row: 1, col: 0, span: 1, field: "text", text: "ETF" },
    { row: 0, col: 1, span: 1, rowSpan: 2, field: "signature", text: "Authorized Signatory", height: 100 },
  ] };
  render(<CustomPayslipTable table={table} valueFor={() => ""} />);
  const signature = screen.getByText("Authorized Signatory").closest("td");
  expect(signature.rowSpan).toBe(2);
  expect(signature.style.height).toBe("100px");
  expect(screen.getByText("ETF")).toBeTruthy();
});

test("resizing a merged signature keeps earlier rows compact", () => {
  const table = { rows: 2, columns: 2, borderColor: "#aaaaaa", headerColor: "#eeeeee", rowHeights: [79, 0], cells: [
    { row: 0, col: 0, span: 1, field: "text", text: "EPF" },
    { row: 1, col: 0, span: 1, field: "text", text: "ETF" },
    { row: 0, col: 1, span: 1, rowSpan: 2, field: "signature", text: "Authorized Signatory" },
  ] };
  function Editor() {
    const [item, setItem] = React.useState({ table });
    return <><TableProperties item={item} selectedPosition="0:1" update={changes => setItem(current => ({ ...current, ...changes }))} /><CustomPayslipTable table={item.table} valueFor={() => ""} /></>;
  }
  render(<Editor />);
  fireEvent.change(screen.getByLabelText("Signature area height (px)"), { target: { value: "120" } });
  const rows = screen.getByRole("table").querySelectorAll("tr");
  expect(rows[0].style.height).toBe("24px");
  expect(rows[1].style.height).toBe("96px");
  expect(screen.getByText("Authorized Signatory").closest("td").style.height).toBe("120px");
});

test("clicking a cell edits its content, column width, and row height", () => {
  function Editor() {
    const [item, setItem] = React.useState({ table: defaultTable() });
    const [position, setPosition] = React.useState("0:0");
    return <><TableProperties item={item} update={changes => setItem(current => ({ ...current, ...changes }))} selectedPosition={position} onSelectPosition={setPosition} /><CustomPayslipTable table={item.table} valueFor={() => ""} selectedPosition={position} onSelectCell={setPosition} /></>;
  }
  const { container } = render(<Editor />);
  fireEvent.click(container.querySelector('[data-table-position="1:1"]'));
  expect(screen.getByLabelText("Edit cell").value).toBe("1:1");
  fireEvent.change(screen.getByLabelText("Cell content"), { target: { value: "employeeId" } });
  expect(screen.getByLabelText("Cell content").value).toBe("employeeId");
  fireEvent.change(screen.getByLabelText("Column 2 width (%)"), { target: { value: "40" } });
  fireEvent.change(screen.getByLabelText("Row 2 minimum height (px)"), { target: { value: "60" } });
  const table = screen.getByRole("table");
  expect(table.querySelectorAll("col")[1].style.width).toBe("40%");
  expect(table.querySelectorAll("tr")[1].style.height).toBe("60px");
});

test("earnings and deduction rows follow the employee data", () => {
  const payslip = { basicSalary: 100, totalAllowances: 30, totalDeductions: 7, netPay: 123, allowances: [{ type: "Transport", amount: 30 }], deductions: [{ type: "Loan", amount: 7 }] };
  const { rerender } = render(<EarningsPayslipTable payslip={payslip} money={value => String(value)} />);
  expect(screen.getByText("Transport")).toBeTruthy();
  expect(screen.getByText("Loan")).toBeTruthy();
  expect(screen.getByText("130")).toBeTruthy();
  rerender(<EarningsPayslipTable payslip={{ ...payslip, allowances: [], deductions: [] }} money={value => String(value)} />);
  expect(screen.queryByText("Transport")).toBeNull();
  expect(screen.queryByText("Loan")).toBeNull();
});

test("vertical layout lists earnings above deductions and uses the employee totals", () => {
  const payslip = { basicSalary: 100, totalAllowances: 30, totalDeductions: 7, netPay: 123, allowances: [{ type: "Transport", amount: 30 }], deductions: [{ type: "Loan", amount: 7 }] };
  const { rerender } = render(<EarningsPayslipTable payslip={payslip} money={String} layout="vertical" />);
  const labels = screen.getAllByRole("row").map(row => row.cells[0].textContent);
  expect(labels).toEqual(["Earnings", "Basic salary", "Transport", "Total earnings", "Deductions", "Loan", "Total deductions", "Net salary"]);
  expect(screen.getByText("130")).toBeTruthy();
  rerender(<EarningsPayslipTable payslip={{ ...payslip, deductions: [] }} money={String} layout="vertical" />);
  expect(screen.queryByText("Loan")).toBeNull();
});

test("earnings table formatting controls widths, row heights, bold and alignment", () => {
  const payslip = { basicSalary: 100, totalAllowances: 0, totalDeductions: 0, netPay: 100, allowances: [], deductions: [] };
  const formatting = { labelWidth: 60, headerHeight: 40, entryHeight: 35, totalHeight: 45, headerBold: false, entryBold: true, totalBold: false, headerAlign: "right", labelAlign: "center", amountAlign: "left" };
  const { container, rerender } = render(<EarningsPayslipTable payslip={payslip} money={String} formatting={formatting} />);
  expect(container.querySelector("col").style.width).toBe("30%");
  expect(screen.getByText("Earnings").style.fontWeight).toBe("normal");
  expect(screen.getByText("Earnings").style.textAlign).toBe("right");
  expect(screen.getByText("Basic salary").parentElement.style.height).toBe("35px");
  expect(screen.getByText("Basic salary").parentElement.style.fontWeight).toBe("bold");
  expect(screen.getByText("Basic salary").style.textAlign).toBe("center");
  expect(screen.getByText("Total earnings").parentElement.style.fontWeight).toBe("normal");
  rerender(<EarningsPayslipTable payslip={payslip} money={String} layout="vertical" formatting={formatting} />);
  expect(container.querySelector("col").style.width).toBe("60%");
  expect(screen.getByText("Net salary").parentElement.style.height).toBe("45px");
});

test("editing a selected earnings cell applies its own format and keeps the payroll amount", () => {
  const payslip = { basicSalary: 100, totalAllowances: 0, totalDeductions: 0, netPay: 100, allowances: [], deductions: [] };
  function Editor() {
    const [item, setItem] = React.useState({ type: "earningsTable" });
    const [position, setPosition] = React.useState(null);
    return <><EarningsCellProperties item={item} position={position} update={changes => setItem(current => ({ ...current, ...changes }))} /><EarningsPayslipTable payslip={payslip} money={String} cells={item.earningsCells} formatting={item.earningsStyle} selectedPosition={position} onSelectCell={setPosition} /></>;
  }
  const { container } = render(<Editor />);
  fireEvent.click(container.querySelector('[data-table-position="earnings:0:amount"]'));
  fireEvent.change(screen.getByLabelText("Alignment"), { target: { value: "center" } });
  fireEvent.change(screen.getByLabelText("Bold"), { target: { value: "true" } });
  fireEvent.change(screen.getByLabelText("Row minimum height (px)"), { target: { value: "55" } });
  const selected = container.querySelector('[data-table-position="earnings:0:amount"]');
  expect(selected.textContent).toBe("100");
  expect(selected.style.textAlign).toBe("center");
  expect(selected.style.fontWeight).toBe("bold");
  expect(selected.style.height).toBe("55px");
  expect(container.querySelector('[data-table-position="earnings:0:label"]').style.textAlign).toBe("left");
  fireEvent.click(container.querySelector('[data-table-position="earningsHeading"]'));
  fireEvent.change(screen.getByLabelText("Cell text"), { target: { value: "Income" } });
  expect(screen.getByText("Income")).toBeTruthy();
});
