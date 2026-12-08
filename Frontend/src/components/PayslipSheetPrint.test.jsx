import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "api/axios";
import { PayslipSheetPrint } from "./PayslipSheetPrint";

jest.mock("api/axios", () => ({ get: jest.fn() }));
jest.mock("react-to-print", () => ({ useReactToPrint: () => jest.fn() }));
jest.mock("components/ui/Dialog", () => ({
  Dialog: ({ children }) => <div>{children}</div>,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h1>{children}</h1>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));
jest.mock("components/PayslipDesignCanvas", () => ({
  PayslipDesignCanvas: ({ payslip }) => <div>{payslip.employeeName}</div>,
  paperDimensions: () => [100, 100],
  SAMPLE_PAYSLIP: { employeeName: "Sample" },
}));

test("preview arranges employees using the active saved layout", async () => {
  axios.get.mockResolvedValue({ data: { design: { paper: "A5", items: [], printLayout: { paper: "A4", orientation: "portrait", width: 210, height: 297, rows: 1, columns: 2 } } } });
  const { container } = render(<PayslipSheetPrint payslips={[{ employeeName: "Amal" }, { employeeName: "Kamal" }, { employeeName: "Nimal" }]} company={{}} onClose={() => {}} />);
  await waitFor(() => expect(screen.getAllByText("Amal")).toHaveLength(1));
  expect(container.querySelectorAll(".payslip-print-sheet")).toHaveLength(2);
  expect(screen.queryByLabelText("Columns")).toBeNull();
});

test("design preview updates the sheet layout in the design", () => {
  const onLayoutChange = jest.fn();
  render(<PayslipSheetPrint designOverride={{ paper: "A5", items: [], printLayout: { paper: "A4", orientation: "portrait", width: 210, height: 297, rows: 2, columns: 1 } }} onLayoutChange={onLayoutChange} company={{}} onClose={() => {}} />);
  expect(screen.getByText("Sample employee 1")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Columns"), { target: { value: "2" } });
  expect(onLayoutChange).toHaveBeenCalledWith(expect.objectContaining({ columns: 2, rows: 2, paper: "A4" }));
});

test("bulk print uses the exact saved design and places one employee in each slot", () => {
  const design = { paper: "A5", items: [], printLayout: { paper: "A4", orientation: "portrait", width: 210, height: 297, rows: 2, columns: 2 } };
  const employees = ["Amal", "Kamal", "Nimal", "Sunil", "Bimal"].map(employeeName => ({ employeeName }));
  const { container } = render(<PayslipSheetPrint designOverride={design} payslips={employees} company={{}} onClose={() => {}} />);
  const pages = container.querySelectorAll(".payslip-print-sheet");
  expect(pages).toHaveLength(2);
  expect(pages[0].style.gridTemplateColumns).toBe("repeat(2, minmax(0, 1fr))");
  expect(pages[0].style.gridTemplateRows).toBe("repeat(2, minmax(0, 1fr))");
  expect(pages[0].firstElementChild.style.alignItems).toBe("flex-start");
  expect(pages[0].textContent).toContain("Amal");
  expect(pages[0].textContent).toContain("Sunil");
  expect(pages[1].textContent).toContain("Bimal");
  expect(screen.queryByLabelText("Rows")).toBeNull();
});

test("prevents printing when the selected arrangement cannot fit at full size", () => {
  const design = { paper: "A5", items: [], printLayout: { paper: "A4", orientation: "portrait", width: 210, height: 297, rows: 4, columns: 4 } };
  render(<PayslipSheetPrint designOverride={design} payslips={[{ employeeName: "Amal" }]} company={{}} onClose={() => {}} />);
  expect(screen.getByRole("alert").textContent).toContain("does not fit");
  expect(screen.getByRole("button", { name: "Print" }).disabled).toBe(true);
});
