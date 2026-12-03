/**
 * core/marker-layout — places the chips of one page so that none covers another and none leaves the page.
 * Requirements: MRK-030, MRK-035.
 */
import type { SystemEnd } from './mark-tools';
import type { Point, Size } from './geometry';

export interface LayoutItem {
  readonly key: string;
  readonly side: SystemEnd;
  /** Middle of its system, from the top of the page; items with the same side and middle belong together. */
  readonly centerY: number;
  readonly width: number;
  readonly height: number;
}

interface Group {
  readonly centerY: number;
  readonly rows: { items: LayoutItem[]; width: number; height: number }[];
  readonly height: number;
}

/** The items of one system and side in rows no wider than `maxWidth`; a wider item has a row of its own. */
function group(items: readonly LayoutItem[], maxWidth: number, gap: number): Group {
  const rows: Group['rows'] = [];
  for (const item of items) {
    const row = rows[rows.length - 1];
    if (row !== undefined && row.width + gap + item.width <= maxWidth) {
      row.items.push(item);
      row.width += gap + item.width;
      row.height = Math.max(row.height, item.height);
    } else {
      rows.push({ items: [item], width: item.width, height: item.height });
    }
  }
  const height = rows.reduce((sum, row) => sum + row.height, gap * (rows.length - 1));
  return { centerY: items[0]!.centerY, rows, height };
}

/**
 * The top-left corner of every item, in the units of the input. Each side has its own half of the page, so the two never meet.
 * The items of a system start at their edge, centered on it, side by side and then in further rows. Where the groups of
 * neighboring systems would collide, the lower one moves down; at the bottom of the page the groups move up again. Only
 * a side whose groups are together taller than the page runs past its bottom, still without overlap.
 */
export function layoutMarkers(items: readonly LayoutItem[], page: Size, gap: number): Map<string, Point> {
  const result = new Map<string, Point>();
  const halfWidth = page.width / 2 - gap;
  for (const side of ['left', 'right'] as const) {
    const byCenter = new Map<number, LayoutItem[]>();
    for (const item of items.filter((i) => i.side === side)) {
      byCenter.set(item.centerY, [...(byCenter.get(item.centerY) ?? []), item]);
    }
    const groups = [...byCenter.values()].map((list) => group(list, halfWidth - gap, gap)).sort((a, b) => a.centerY - b.centerY);

    const tops: number[] = [];
    let free = 0;
    for (const g of groups) {
      const top = Math.max(free, g.centerY - g.height / 2);
      tops.push(top);
      free = top + g.height + gap;
    }
    let limit = page.height;
    for (let i = groups.length - 1; i >= 0; i--) {
      tops[i] = Math.min(tops[i]!, limit - groups[i]!.height);
      limit = tops[i]! - gap;
    }
    free = 0;
    groups.forEach((g, i) => {
      let y = Math.max(free, tops[i]!);
      free = y + g.height + gap;
      for (const row of g.rows) {
        let inward = gap;
        for (const item of row.items) {
          result.set(item.key, { x: side === 'left' ? inward : page.width - inward - item.width, y: y + (row.height - item.height) / 2 });
          inward += item.width + gap;
        }
        y += row.height + gap;
      }
    });
  }
  return result;
}
