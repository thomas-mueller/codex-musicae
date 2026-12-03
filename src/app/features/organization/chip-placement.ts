import type { Point, Rect } from '../../core';

interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * ORG-014, MRK-056: top-left of a floating control in content coordinates, below `bar` and aligned with its `side` edge
 * (on the right one with the gap as inset); flips above it when it would leave the viewport at the bottom, and is clamped
 * into the viewport.
 */
export function chipPlacement(bar: Rect, chip: Size, viewport: Rect, gap: number, side: 'left' | 'right' = 'right'): Point {
  const maxX = viewport.x + viewport.width - chip.width;
  const preferredX = side === 'left' ? bar.x : bar.x + bar.width - chip.width - gap;
  const x = Math.max(viewport.x, Math.min(preferredX, maxX));
  const below = bar.y + bar.height + gap;
  const above = bar.y - gap - chip.height;
  const fitsBelow = below + chip.height <= viewport.y + viewport.height;
  const preferred = fitsBelow || above < viewport.y ? below : above;
  const maxY = viewport.y + viewport.height - chip.height;
  return { x, y: Math.max(viewport.y, Math.min(preferred, maxY)) };
}
