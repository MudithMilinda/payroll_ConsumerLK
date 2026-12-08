export function sheetLayout(width, height, columns, rows, designWidth, designHeight, margin = 0, gap = 0) {
  const slotWidth = (width - 2 * margin - (columns - 1) * gap) / columns;
  const slotHeight = (height - 2 * margin - (rows - 1) * gap) / rows;
  return { margin, gap, slotWidth, slotHeight, fits: slotWidth + 0.001 >= designWidth && slotHeight + 0.001 >= designHeight };
}

export function sheetPaperDimensions(layout) {
  if (layout.paper === "custom") return [layout.width, layout.height];
  const [width, height] = layout.paper === "A5" ? [148, 210] : [210, 297];
  return layout.orientation === "landscape" ? [height, width] : [width, height];
}
