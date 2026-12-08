import { applyPayslipFlow, calculateFlowPositions, defaultSignatureGap, duplicatePayslipField, preserveSignatureGaps, rebaseFlowForDrag, signatureDragPlacement } from "./payslipFlow";

test("table flow leaves enough space for its bottom border at preview zoom", () => {
  const content = { scrollHeight: 100, getBoundingClientRect: () => ({ height: 150 }) };
  const node = { dataset: { payslipId: "table" }, style: {}, querySelector: () => content };
  const paper = { clientHeight: 1000, getBoundingClientRect: () => ({ height: 1500 }), querySelectorAll: () => [node] };
  applyPayslipFlow(paper, { items: [{ id: "table", type: "table", x: 5, y: 5, width: 80, height: 12 }] });
  expect(node.style.height).toBe("10.2%");
});

test("text flow leaves room for the field border without clipping", () => {
  const content = { scrollHeight: 23, getBoundingClientRect: () => ({ height: 23.2 }) };
  const node = { dataset: { payslipId: "text" }, style: {}, querySelector: () => content };
  const paper = { clientHeight: 1000, getBoundingClientRect: () => ({ height: 1000 }), querySelectorAll: () => [node] };
  applyPayslipFlow(paper, { items: [{ id: "text", type: "text", x: 5, y: 5, width: 80, height: 4 }] });
  expect(node.style.height).toBe("2.6%");
});

test("following fields move up or down with changing content height", () => {
  const items = [
    { id: "earnings", x: 5, y: 10, width: 80, height: 15 },
    { id: "deductions", x: 5, y: 27, width: 80, height: 15 },
    { id: "net", x: 5, y: 44, width: 80, height: 5 },
  ];
  expect(calculateFlowPositions(items, { earnings: 5, deductions: 5, net: 5 })).toEqual({ earnings: 10, deductions: 17, net: 24 });
  expect(calculateFlowPositions(items, { earnings: 20, deductions: 20, net: 5 })).toEqual({ earnings: 10, deductions: 32, net: 54 });
});

test("dragging a signature sets its gap based on the visible preceding field", () => {
  const net = { id: "net", x: 5, y: 40, width: 90, height: 5, visibleBottom: 48 };
  const signature = { id: "signature", type: "signature", x: 60, y: 75, width: 30, height: 8 };
  const below = signatureDragPlacement(signature, 60, 58, [net]);
  expect(below).toEqual({ x: 60, y: 58, gapBefore: 10 });
  expect(calculateFlowPositions([net, { ...signature, ...below }], { net: 8 }).signature).toBe(58);
  expect(signatureDragPlacement(signature, 60, 30, [net])).toEqual({ x: 60, y: 30, gapBefore: undefined });
});

test("independent side-by-side columns do not move each other", () => {
  const items = [
    { id: "left", x: 0, y: 10, width: 40, height: 10 },
    { id: "right", x: 60, y: 10, width: 40, height: 10 },
    { id: "leftNext", x: 0, y: 22, width: 40, height: 5 },
    { id: "rightNext", x: 60, y: 22, width: 40, height: 5 },
  ];
  expect(calculateFlowPositions(items, { left: 4, right: 15 })).toEqual({ left: 10, right: 10, leftNext: 16, rightNext: 27 });
});

test("a field below two columns follows the taller column", () => {
  const items = [
    { id: "left", x: 0, y: 10, width: 40, height: 10 },
    { id: "right", x: 60, y: 10, width: 40, height: 10 },
    { id: "total", x: 0, y: 22, width: 100, height: 5 },
  ];
  expect(calculateFlowPositions(items, { left: 15, right: 5 }).total).toBe(27);
  expect(calculateFlowPositions(items, { left: 5, right: 15 }).total).toBe(27);
});

test("signature follows the preceding field without a large empty gap", () => {
  const items = [
    { id: "net", type: "netPay", x: 5, y: 40, width: 90, height: 5 },
    { id: "signature", type: "signature", x: 60, y: 75, width: 30, height: 8 },
  ];
  expect(calculateFlowPositions(items, { net: 3, signature: 8 }).signature).toBe(45);
  expect(calculateFlowPositions(items, { net: 10, signature: 8 }).signature).toBe(52);
  expect(calculateFlowPositions([{ ...items[1], y: 46 }, items[0]], { net: 3, signature: 8 }).signature).toBe(44);
  expect(calculateFlowPositions([items[0], { ...items[1], gapBefore: 10 }], { net: 3 }).signature).toBe(53);
  expect(calculateFlowPositions([items[0], { ...items[1], gapBefore: 0 }], { net: 3 }).signature).toBe(43);
  expect(defaultSignatureGap(items, items[1])).toBe(2);
});

test("moving a field keeps other visible positions while retaining later content flow", () => {
  const items = [
    { id: "earnings", x: 5, y: 10, width: 80, height: 15 },
    { id: "deductions", x: 5, y: 27, width: 80, height: 15 },
    { id: "net", x: 5, y: 44, width: 80, height: 5 },
    { id: "signature", type: "signature", x: 60, y: 60, width: 30, height: 8 },
  ];
  const boxes = [
    { id: "earnings", visibleTop: 10, visibleHeight: 5 },
    { id: "deductions", visibleTop: 17, visibleHeight: 5 },
    { id: "net", visibleTop: 24, visibleHeight: 3 },
    { id: "signature", visibleTop: 29, visibleHeight: 8 },
  ];
  const base = rebaseFlowForDrag(items, boxes);
  const moved = preserveSignatureGaps(base.map(item => item.id === "earnings" ? { ...item, x: 10, y: 5 } : item), "earnings");
  const actual = calculateFlowPositions(moved, { earnings: 5, deductions: 5, net: 3, signature: 8 });
  expect(actual).toEqual({ earnings: 5, deductions: 17, net: 24, signature: 29 });
  expect(calculateFlowPositions(moved, { earnings: 10, deductions: 5, net: 3, signature: 8 }).net).toBe(29);
});

test("does not rebase a field outside the paper", () => {
  expect(rebaseFlowForDrag([{ id: "a", y: 5, x: 0, width: 30, height: 10 }], [{ id: "a", visibleTop: 95, visibleHeight: 10 }])).toBeNull();
});

test("moving a field between other fields leaves the others where they were", () => {
  const items = [
    { id: "first", x: 5, y: 10, width: 80, height: 10 },
    { id: "last", x: 5, y: 50, width: 80, height: 10 },
    { id: "moving", x: 5, y: 70, width: 80, height: 10 },
  ];
  const base = rebaseFlowForDrag(items, [
    { id: "first", visibleTop: 10, visibleHeight: 4 },
    { id: "last", visibleTop: 44, visibleHeight: 4 },
    { id: "moving", visibleTop: 58, visibleHeight: 4 },
  ]);
  const moved = preserveSignatureGaps(base.map(item => item.id === "moving" ? { ...item, y: 30 } : item), "moving");
  const actual = calculateFlowPositions(moved, { first: 4, moving: 4, last: 4 });
  expect(actual).toEqual({ first: 10, moving: 30, last: 44 });
});

test("duplicate preserves field size and style and stays inside the paper", () => {
  const items = [{ id: "line", type: "line", x: 60, y: 90, width: 40, height: 10, text: "", fontSize: 14, bold: true, border: false, align: "right", lineStyle: "double" }];
  const result = duplicatePayslipField(items, "line", "copy", [{ id: "line", visibleTop: 90, visibleHeight: 10 }]);
  expect(result[1]).toMatchObject({ id: "copy", type: "line", x: 58, y: 88, width: 40, height: 10, fontSize: 14, bold: true, align: "right", lineStyle: "double" });
  expect(items[0].id).toBe("line");
  expect(duplicatePayslipField(items, "missing", "copy", [])).toBeNull();
});
