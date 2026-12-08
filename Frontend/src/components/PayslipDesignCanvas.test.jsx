import React from "react";
import { fireEvent, render } from "@testing-library/react";
import { PayslipDesignCanvas, printPaperSize } from "./PayslipDesignCanvas";
import { defaultTable } from "./PayslipTables";

test("a resized custom table uses its configured paper height and can return to automatic sizing", () => {
  const item = { id: "table", type: "table", x: 5, y: 5, width: 80, height: 20, text: "", fontSize: 12, align: "left", bold: false, border: false, table: defaultTable(), tableHeightEnabled: true };
  const design = { paper: "custom", paperWidth: 100, paperHeight: 200, orientation: "portrait", items: [item] };
  const { container, rerender } = render(<PayslipDesignCanvas design={design} />);
  expect(container.querySelector("table").style.height).toBe("40mm");
  rerender(<PayslipDesignCanvas design={{ ...design, items: [{ ...item, height: 30 }] }} />);
  expect(container.querySelector("table").style.height).toBe("60mm");
  rerender(<PayslipDesignCanvas design={{ ...design, items: [{ ...item, tableHeightEnabled: false }] }} />);
  expect(container.querySelector("table").style.height).toBe("");
});

test("custom paper dimensions update the preview and print size", () => {
  const design = { paper: "custom", paperWidth: 100, paperHeight: 150, orientation: "portrait", items: [] };
  const { container, rerender } = render(<PayslipDesignCanvas design={design} />);
  expect(container.firstChild.style.width).toBe("100mm");
  expect(container.firstChild.style.height).toBe("150mm");
  const resized = { ...design, paperWidth: 180, paperHeight: 200 };
  rerender(<PayslipDesignCanvas design={resized} />);
  expect(container.firstChild.style.width).toBe("180mm");
  expect(container.firstChild.style.height).toBe("200mm");
  expect(printPaperSize(resized)).toBe("180mm 200mm");
});

test("signature field renders its label and a line for signing", () => {
  const design = { paper: "A4", orientation: "portrait", items: [{ id: "signature", type: "signature", x: 5, y: 70, width: 30, height: 8, text: "Employee Signature", fontSize: 12, align: "left", bold: false, border: false }] };
  const { getByText } = render(<PayslipDesignCanvas design={design} />);
  expect(getByText("Employee Signature").style.borderTop).toBe("1px solid black");
});

test("line field renders a horizontal divider at the chosen width", () => {
  const design = { paper: "A4", orientation: "portrait", items: [{ id: "line", type: "line", x: 5, y: 20, width: 60, height: 2, text: "", fontSize: 12, align: "left", bold: false, border: false }] };
  const { getByLabelText } = render(<PayslipDesignCanvas design={design} />);
  const line = getByLabelText("Horizontal line");
  expect(line.firstChild.style.borderTop).toBe("1px solid black");
  expect(line.closest("[data-payslip-field]").style.width).toBe("60%");
});

test("line fields render solid, dotted and double styles", () => {
  const item = { id: "line", type: "line", x: 5, y: 20, width: 60, height: 2, text: "", fontSize: 12, align: "left", bold: false, border: false };
  const design = { paper: "A4", orientation: "portrait", items: [item] };
  const { getByLabelText, rerender } = render(<PayslipDesignCanvas design={design} />);
  expect(getByLabelText("Horizontal line").firstChild.style.borderTop).toBe("1px solid black");
  rerender(<PayslipDesignCanvas design={{ ...design, items: [{ ...item, lineStyle: "dotted" }] }} />);
  expect(getByLabelText("Horizontal line").firstChild.style.borderTop).toBe("1px dotted black");
  rerender(<PayslipDesignCanvas design={{ ...design, items: [{ ...item, lineStyle: "double" }] }} />);
  expect(getByLabelText("Horizontal line").firstChild.style.borderTop).toBe("3px double black");
});

test("field opacity applies to content and border, and defaults to fully visible", () => {
  const item = { id: "text", type: "text", x: 5, y: 5, width: 50, height: 4, text: "Example", fontSize: 12, align: "left", bold: false, border: true };
  const design = { paper: "A4", orientation: "portrait", items: [item] };
  const { getByText, rerender } = render(<PayslipDesignCanvas design={design} />);
  expect(getByText("Example").style.opacity).toBe("1");
  rerender(<PayslipDesignCanvas design={{ ...design, items: [{ ...item, opacity: 35 }] }} />);
  expect(getByText("Example").style.opacity).toBe("0.35");
  expect(getByText("Example").parentElement.style.border).toContain("0.35");
  rerender(<PayslipDesignCanvas design={{ ...design, items: [{ ...item, opacity: 0 }] }} />);
  expect(getByText("Example").style.opacity).toBe("0");
});

test("text fields wrap and grow beyond their minimum height", () => {
  const design = { paper: "A4", orientation: "portrait", items: [{ id: "name", type: "companyName", x: 5, y: 5, width: 30, height: 4, text: "", fontSize: 12, align: "left", bold: false, border: false }] };
  const { getByText } = render(<PayslipDesignCanvas design={design} company={{ name: "A long company name" }} />);
  const field = getByText("A long company name").closest("[data-payslip-field]");
  expect(field.style.height).toBe("auto");
  expect(field.style.minHeight).toBe("4%");
  expect(field.style.whiteSpace).toBe("pre-wrap");
});

test("company name uses the company setting without a saved field label", () => {
  const design = { paper: "A4", orientation: "portrait", items: [{ id: "name", type: "companyName", x: 5, y: 5, width: 60, height: 4, text: "Company name: ", fontSize: 12, align: "left", bold: false, border: false }] };
  const { getByText, queryByText, rerender } = render(<PayslipDesignCanvas design={design} company={{ name: "El-Toro Roofing Products Ltd." }} />);
  expect(getByText("El-Toro Roofing Products Ltd.")).toBeTruthy();
  expect(queryByText(/Company name:/)).toBeNull();
  rerender(<PayslipDesignCanvas design={design} company={{ name: "Updated Company" }} />);
  expect(getByText("Updated Company")).toBeTruthy();
});

test("employee details align labels and values with a common column width", () => {
  const base = { x: 5, y: 5, width: 50, height: 4, fontSize: 12, align: "left", bold: false, border: false };
  const design = { paper: "A4", orientation: "portrait", items: [
    { ...base, id: "id", type: "employeeId", text: "Employee ID: " },
    { ...base, id: "employee", type: "employeeName", text: "Employee: " },
    { ...base, id: "role", type: "designation", text: "Designation: " },
  ] };
  const { getByText } = render(<PayslipDesignCanvas design={design} payslip={{ employeeId: "1", employeeName: "Ajith Perera", employee: { designation: "STORE KEEPER" } }} />);
  for (const label of ["Employee No", "Employee Name", "Designation"]) {
    expect(getByText(label).parentElement.style.gridTemplateColumns).toBe("120px 8px minmax(0, 1fr)");
  }
  const name = getByText("Ajith Perera");
  expect(name.previousSibling.textContent).toBe(":");
  expect(name.style.minWidth).toBe("0");
});

test("basic salary amount is aligned to the right edge of the field", () => {
  const design = { paper: "A4", orientation: "portrait", items: [{ id: "basic", type: "basicSalary", x: 5, y: 20, width: 80, height: 4, text: "Basic salary: ", fontSize: 12, align: "left", bold: true, border: false }] };
  const { getByText } = render(<PayslipDesignCanvas design={design} payslip={{ basicSalary: 75000 }} />);
  expect(getByText("75,000.00").parentElement.style.justifyContent).toBe("space-between");
  expect(getByText("75,000.00").style.textAlign).toBe("right");
  expect(getByText("Basic salary:")).toBeTruthy();
});

test("resize handles appear only in the editor and do not start a field move", () => {
  const design = { paper: "A4", orientation: "portrait", items: [{ id: "name", type: "companyName", x: 5, y: 5, width: 30, height: 4, text: "", fontSize: 12, align: "left", bold: false, border: false }] };
  const onDragStart = jest.fn();
  const onResizeStart = jest.fn(event => event.stopPropagation());
  const { getByRole, queryByRole, rerender } = render(<PayslipDesignCanvas design={design} selectedId="name" onDragStart={onDragStart} onResizeStart={onResizeStart} />);
  fireEvent.pointerDown(getByRole("button", { name: "Resize Company name width and height" }));
  expect(onResizeStart).toHaveBeenCalledWith(expect.anything(), design.items[0], "both");
  expect(onDragStart).not.toHaveBeenCalled();
  rerender(<PayslipDesignCanvas design={design} selectedId="name" />);
  expect(queryByRole("button", { name: /resize company name/i })).toBeNull();
});
