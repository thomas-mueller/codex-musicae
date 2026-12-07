/**
 * core/indicator — the "x / n" and "x / n+" counter of the bottom bar. Requirements: ORG-004, ORG-064, SLD-016.
 */

/** How the counter is written (`T:layout`). */
interface IndicatorStyle {
  readonly separator: string;
  /** Appended to n while more can still arrive. */
  readonly openSuffix: string;
}

/** `position` is 1-based. With `open`, n is what has arrived so far; it can be below the position. */
export function counterText(position: number, count: number, open: boolean, style: IndicatorStyle): string {
  return `${position}${style.separator}${count}${open ? style.openSuffix : ''}`;
}
