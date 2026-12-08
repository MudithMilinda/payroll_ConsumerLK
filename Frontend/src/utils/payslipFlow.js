// Preserve normal field gaps; signature spacing can be adjusted independently.
// Only horizontally overlapping fields follow each other.
const baselineHeight = item => item.flowHeight ?? item.height;

function findFlowParents(items, item) {
  return items.filter(other => other.id !== item.id && other.y + baselineHeight(other) <= item.y + 0.0001 && Math.min(item.x + item.width, other.x + other.width) - Math.max(item.x, other.x) > 0.01);
}

export function defaultSignatureGap(items, item) {
  const parent = findFlowParents(items, item).sort((a, b) => (b.y + baselineHeight(b)) - (a.y + baselineHeight(a)))[0];
  return parent ? Math.min(2, Math.max(0, item.y - parent.y - baselineHeight(parent))) : 2;
}

// Place the signature where it is dropped while keeping its gap relative to
// the nearest visible field above it, so it can still follow changing content.
export function signatureDragPlacement(item, desiredX, desiredY, boxes) {
  const x = Math.max(0, Math.min(100 - item.width, desiredX));
  const y = Math.max(0, Math.min(100 - item.height, desiredY));
  const parent = boxes.filter(box => box.id !== item.id && box.visibleBottom <= y + 0.0001 && box.y + baselineHeight(box) <= 100 - item.height && Math.min(x + item.width, box.x + box.width) - Math.max(x, box.x) > 0.01)
    .sort((a, b) => b.visibleBottom - a.visibleBottom)[0];
  if (!parent) return { x, y, gapBefore: undefined };
  return { x, y: Math.max(y, parent.y + baselineHeight(parent)), gapBefore: Math.max(0, Math.min(100, y - parent.visibleBottom)) };
}

// Capture what the designer currently sees before changing relationships. The
// baseline height is separate from the editable field height, so later changes
// in employee data can still move following fields without affecting a drag.
export function rebaseFlowForDrag(items, boxes) {
  const rebased = items.map(item => {
    const box = boxes.find(candidate => candidate.id === item.id);
    if (!box || !Number.isFinite(box.visibleTop) || !Number.isFinite(box.visibleHeight)) return null;
    const y = Math.round(box.visibleTop * 10000) / 10000;
    if (y < 0 || y + item.height > 100.001 || box.visibleHeight < 0 || y + box.visibleHeight > 100.001) return null;
    return { ...item, y, flowHeight: Math.round(box.visibleHeight * 10000) / 10000 };
  });
  if (rebased.some(item => !item)) return null;
  return preserveSignatureGaps(rebased);
}

export function preserveSignatureGaps(items, movingId) {
  return items.map(item => {
    if (item.type !== "signature" || item.id === movingId) return item;
    const parent = findFlowParents(items, item).sort((a, b) => (b.y + baselineHeight(b)) - (a.y + baselineHeight(a)))[0];
    return { ...item, gapBefore: parent ? Math.max(0, Math.round((item.y - parent.y - baselineHeight(parent)) * 10000) / 10000) : undefined };
  });
}

export function duplicatePayslipField(items, selectedId, newId, boxes) {
  const base = rebaseFlowForDrag(items, boxes) || items;
  const selected = base.find(item => item.id === selectedId);
  if (!selected || base.length >= 100) return null;
  const offset = (value, max) => value + 2 <= max ? value + 2 : Math.max(0, value - 2);
  const duplicate = { ...selected, id: newId, x: offset(selected.x, 100 - selected.width), y: offset(selected.y, 100 - selected.height) };
  return preserveSignatureGaps([...base, duplicate]);
}
export function calculateFlowPositions(items, contentHeights) {
  const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const positions = {};
  for (const item of ordered) {
    const parent = ordered
      .filter(other => other.id !== item.id && other.y + baselineHeight(other) <= item.y + 0.0001 && Math.min(item.x + item.width, other.x + other.width) - Math.max(item.x, other.x) > 0.01)
      .sort((a, b) => (b.y + baselineHeight(b)) - (a.y + baselineHeight(a)) || ((positions[b.id] ?? b.y) + (contentHeights[b.id] ?? b.height)) - ((positions[a.id] ?? a.y) + (contentHeights[a.id] ?? a.height)))[0];
    if (!parent) {
      positions[item.id] = item.y;
    } else {
      const originalGap = Math.max(0, item.y - (parent.y + baselineHeight(parent)));
      const gap = item.type === "signature" ? (item.gapBefore ?? Math.min(originalGap, 2)) : originalGap;
      positions[item.id] = positions[parent.id] + (contentHeights[parent.id] ?? parent.height) + gap;
    }
  }
  return positions;
}

export function applyPayslipFlow(paper, design) {
  if (!paper || !paper.clientHeight) return;
  const nodes = Array.from(paper.querySelectorAll("[data-payslip-id]"));
  const heights = {};
  for (const item of design.items) {
    const node = nodes.find(element => element.dataset.payslipId === item.id);
    if (!node) continue;
    const content = node.querySelector("[data-payslip-content]");
    if (["logo", "signature", "line"].includes(item.type) || !content) {
      heights[item.id] = item.height;
    } else {
      // Width is fixed by the designer; content height reflects wrapping and rows.
      const scale = paper.getBoundingClientRect().height / paper.clientHeight || 1;
      const px = Math.max(content.scrollHeight, content.getBoundingClientRect().height / scale);
      // The field uses a one-pixel border on each side, including when transparent.
      // Include it in the border-box height so fitting content is not clipped.
      const height = Math.ceil(px) + 2;
      heights[item.id] = height / paper.clientHeight * 100;
    }
  }
  const positions = calculateFlowPositions(design.items, heights);
  for (const item of design.items) {
    const node = nodes.find(element => element.dataset.payslipId === item.id);
    if (!node) continue;
    const top = `${positions[item.id]}%`;
    if (node.style.top !== top) node.style.top = top;
    if (!["logo", "signature", "line"].includes(item.type)) {
      const height = `${heights[item.id]}%`;
      if (node.style.height !== height) node.style.height = height;
      if (node.style.minHeight !== "0px") node.style.minHeight = "0px";
    }
  }
}
