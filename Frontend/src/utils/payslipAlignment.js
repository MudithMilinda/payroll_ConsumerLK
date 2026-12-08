// Snap the moving box's edges or centre to those of another box or the page.
export function snapAxis(position, size, otherBoxes, pixelSize, disabled = false) {
  const clamp = value => Math.max(0, Math.min(100 - size, value));
  const raw = clamp(position);
  if (disabled || !pixelSize) return { position: raw, guide: null };
  const targets = [0, 50, 100];
  otherBoxes.forEach(({ start, length }) => targets.push(start, start + length / 2, start + length));
  const offsets = [0, size / 2, size];
  // A small threshold keeps alignment helpful without making closely spaced
  // fields feel stuck together while dragging.
  const threshold = 3 * 100 / pixelSize;
  let best = null;
  for (const target of targets) {
    for (const offset of offsets) {
      const aligned = target - offset;
      const distance = Math.abs(aligned - raw);
      if (aligned < 0 || aligned > 100 - size || distance > threshold) continue;
      if (!best || distance < best.distance) best = { position: aligned, guide: target, distance };
    }
  }
  return best ? { position: best.position, guide: best.guide } : { position: raw, guide: null };
}

export function resizeField(drag, pointerX, pointerY, scrollLeft, scrollTop) {
  const round = value => Math.round(value * 10000) / 10000;
  const changes = {};
  if (drag.axis !== "height") changes.width = round(Math.max(5, Math.min(100 - drag.x, drag.width + (pointerX - drag.startX + scrollLeft - drag.startScrollLeft) / drag.paper.width * 100)));
  if (drag.axis !== "width") changes.height = round(Math.max(2, Math.min(100 - drag.y, drag.height + (pointerY - drag.startY + scrollTop - drag.startScrollTop) / drag.paper.height * 100)));
  return changes;
}
