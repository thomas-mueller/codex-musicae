/** core/tooltip-position — where a tooltip or a menu goes so that it stays on the screen. Requirements: UIX-027, UIX-040, UIX-041. */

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

export type TooltipSide = 'above' | 'below';

/** The side of its control a menu opens on. */
export type MenuSide = TooltipSide | 'left' | 'right';

/** `value` within [min, max]; a range that is too small (a tooltip larger than the area) gives its start. */
const within = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

/**
 * The top left corner of a tooltip of `size` for the control `anchor`, inside `area` shrunk by `gap` on every side.
 * Horizontally it is centred on the control and pushed inside. Vertically it touches the control on the preferred
 * `side`; if that side has no room it goes to the other one, so the control stays visible; if neither has room it is
 * pushed inside from the preferred side.
 */
export function placeTooltip(anchor: Edges, size: Size, area: Edges, side: TooltipSide, gap: number): { readonly left: number; readonly top: number } {
  const minTop = area.top + gap;
  const maxTop = area.bottom - gap - size.height;
  const tops = { above: anchor.top - size.height, below: anchor.bottom };
  const other: TooltipSide = side === 'above' ? 'below' : 'above';
  const fits = (top: number): boolean => top >= minTop && top <= maxTop;
  const top = fits(tops[side]) ? tops[side] : fits(tops[other]) ? tops[other] : within(tops[side], minTop, maxTop);
  const centred = (anchor.left + anchor.right - size.width) / 2;
  return { left: within(centred, area.left + gap, area.right - gap - size.width), top };
}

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
    const other: TooltipSide = side === 'above' ? 'below' : 'above';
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
