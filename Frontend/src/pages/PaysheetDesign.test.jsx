import React, { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NumericProperty } from "../components/ui/NumericProperty";
import PaysheetDesign from "./PaysheetDesign";
import { DEFAULT_PAYSLIP_DESIGN } from "../components/PayslipDesignCanvas";
import axios from "api/axios";

jest.mock("api/axios", () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock("react-router-dom", () => ({ Link: ({ children }) => children }), { virtual: true });

test("numeric properties can be cleared and replaced without immediately restoring the minimum", () => {
  function Example() {
    const [value, setValue] = useState(12);
    return <NumericProperty value={value} min={6} max={36} onChange={setValue} />;
  }
  render(<Example />);
  const input = screen.getByRole("spinbutton");
  fireEvent.change(input, { target: { value: "" } });
  expect(input.value).toBe("");
  fireEvent.change(input, { target: { value: "1" } });
  expect(input.value).toBe("1");
  fireEvent.change(input, { target: { value: "18" } });
  fireEvent.blur(input);
  expect(input.value).toBe("18");
});

test("a saved design can be selected and activated", async () => {
  const designs = [
    { id: 1, name: "First", design: DEFAULT_PAYSLIP_DESIGN, active: true },
    { id: 2, name: "Second", design: DEFAULT_PAYSLIP_DESIGN, active: false },
  ];
  axios.get.mockImplementation(url => Promise.resolve({ data: url === "/company" ? { data: {} } : { designs } }));
  axios.post.mockResolvedValue({ data: {} });
  render(<PaysheetDesign />);
  const selector = await screen.findByLabelText("Saved designs");
  await waitFor(() => expect(selector.value).toBe("1"));
  fireEvent.change(selector, { target: { value: "2" } });
  const activate = screen.getByRole("button", { name: "Set active" });
  expect(activate.disabled).toBe(false);
  fireEvent.click(activate);
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith("/company/payslip-designs/2/activate"));
  await screen.findByRole("button", { name: "Active" });
});

test("saving the sheet preview persists its layout with the design", async () => {
  const designs = [{ id: 3, name: "Payroll", design: { ...DEFAULT_PAYSLIP_DESIGN, paper: "custom", paperWidth: 50, paperHeight: 50 }, active: true }];
  axios.get.mockImplementation(url => Promise.resolve({ data: url === "/company" ? { data: {} } : { designs } }));
  axios.post.mockResolvedValue({ data: { id: 3 } });
  render(<PaysheetDesign />);
  const configure = await screen.findByRole("button", { name: "Configure & preview" });
  await waitFor(() => expect(configure.disabled).toBe(false));
  fireEvent.click(configure);
  fireEvent.change(screen.getByLabelText("Rows"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith("/company/payslip-design", expect.objectContaining({
    designId: 3, name: "Payroll", design: expect.objectContaining({ printLayout: expect.objectContaining({ rows: 3, columns: 1, paper: "A4" }) }),
  })));
  await waitFor(() => expect(screen.queryByText("Print layout preview")).toBeNull());
});

test("undo and redo reverse changes to the payslip design", async () => {
  const designs = [{ id: 1, name: "Payroll", design: DEFAULT_PAYSLIP_DESIGN, active: true }];
  axios.get.mockImplementation(url => Promise.resolve({ data: url === "/company" ? { data: {} } : { designs } }));
  render(<PaysheetDesign />);
  const paper = await screen.findByLabelText("Paper size");
  await waitFor(() => expect(screen.getByRole("button", { name: "Undo" }).disabled).toBe(true));
  fireEvent.change(paper, { target: { value: "A5" } });
  expect(paper.value).toBe("A5");
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(paper.value).toBe("A4");
  fireEvent.click(screen.getByRole("button", { name: "Redo" }));
  expect(paper.value).toBe("A5");
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  expect(paper.value).toBe("A4");
  fireEvent.keyDown(window, { key: "z", metaKey: true, shiftKey: true });
  expect(paper.value).toBe("A5");
});
