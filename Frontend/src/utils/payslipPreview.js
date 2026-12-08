export function fitPayslipScale(paperWidthMm, viewportWidthPx) {
  if (!Number.isFinite(paperWidthMm) || paperWidthMm <= 0 || !Number.isFinite(viewportWidthPx) || viewportWidthPx <= 32) return 1;
  return Math.min(1, (viewportWidthPx - 32) / (paperWidthMm * 96 / 25.4));
}
