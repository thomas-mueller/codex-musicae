// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { GAP, PAGE, layoutCases } from './fixtures/marker-layout.cases';
import { layoutMarkers } from './marker-layout';
import type { LayoutItem } from './marker-layout';

describe('layoutMarkers', () => {
  for (const c of layoutCases) {
    it(`${c.req} ${c.id} ${c.name}`, () => {
      expect(Object.fromEntries(layoutMarkers(c.items, PAGE, GAP))).toEqual(c.expected);
    });
  }

  it('MRK-030 many chips of long texts on neighboring systems never cover each other and stay on the page', () => {
    const page = { width: 600, height: 800 };
    const items: LayoutItem[] = Array.from({ length: 36 }, (_, i) => ({
      key: String(i),
      side: i % 2 === 0 ? 'left' : 'right',
      centerY: 60 + Math.floor(i / 6) * 40,
      width: 40 + ((i * 53) % 150),
      height: 16 + ((i * 7) % 3) * 12,
    }));
    const places = layoutMarkers(items, page, GAP);
    const rects = items.map((item) => ({ ...places.get(item.key)!, width: item.width, height: item.height }));
    rects.forEach((a, i) => {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= page.width && a.y + a.height <= page.height, `chip ${i} on the page`).toBe(true);
      rects.slice(i + 1).forEach((b, j) => {
        const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
        expect(overlap, `chips ${i} and ${i + 1 + j}`).toBe(false);
      });
    });
  });
});
