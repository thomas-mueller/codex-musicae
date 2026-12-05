/** core/tooltip-position — where a menu goes so that it stays on the screen. Requirements: UIX-040, UIX-041. */

/** A rectangle by its edges, in CSS pixels of the window. */
export interface Edges {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

/** The side of its control a menu opens on. */
export type MenuSide = 'above' | 'below' | 'left' | 'right';

/** `value` within [min, max]; a range that is too small (a menu larger than the area) gives its start. */
const within = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

/**
 * The top left corner and the height limit of a menu of `size` (its whole content) for the control `anchor`, inside
 * `area`. The menu never covers its control and never leaves the area: content higher than `maxHeight` scrolls.
 * - above, below: the preferred side if the content fits, else the other, else the side with more room; centred on the
 *   control and pushed sideways.
 * - left, right: beside the control, as the menus of a desktop: downward from the control's top if it fits, else upward
 *   from its bottom, else the direction with more room.
 */
export function placeMenu(anchor: Edges, size: Size, area: Edges, side: MenuSide): { readonly left: number; readonly top: number; readonly maxHeight: number } {
  if (side === 'above' || side === 'below') {
    const room = { above: anchor.top - area.top, below: area.bottom - anchor.bottom };
    const other: MenuSide = side === 'above' ? 'below' : 'above';
    const chosen = size.height <= room[side] ? side : size.height <= room[other] || room[other] > room[side] ? other : side;
    const maxHeight = room[chosen];
    const top = chosen === 'below' ? anchor.bottom : anchor.top - Math.min(size.height, maxHeight);
    const centred = (anchor.left + anchor.right - size.width) / 2;
    return { left: within(centred, area.left, area.right - size.width), top, maxHeight };
  }
  const down = area.bottom - anchor.top;
  const up = anchor.bottom - area.top;
  const downward = size.height <= down || (size.height > up && down >= up);
  const maxHeight = downward ? down : up;
  const top = downward ? anchor.top : anchor.bottom - Math.min(size.height, maxHeight);
  const beside = side === 'right' ? anchor.right : anchor.left - size.width;
  return { left: within(beside, area.left, area.right - size.width), top, maxHeight };
}
