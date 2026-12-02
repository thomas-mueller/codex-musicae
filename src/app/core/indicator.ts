/**
 * core/indicator — the "x / n" and "x / n+ / total" counter of the bottom bar. Requirements: ORG-004, ORG-032, SLD-016.
 */

/** How the counter is written (`T:layout`). */
interface IndicatorStyle {
  readonly separator: string;
  /** Appended to n while more can still arrive. */
  readonly openSuffix: string;
}

/**
 * `position` is 1-based. With `open`, n is what has arrived so far; it can be below the position (ORG-032). A `total` is
 * written after it, where it is known beside what has arrived.
 */
export function counterText(position: number, count: number, open: boolean, style: IndicatorStyle, total?: number): string {
  const arrived = `${position}${style.separator}${count}${open ? style.openSuffix : ''}`;
  return total === undefined ? arrived : `${arrived}${style.separator}${total}`;
}
