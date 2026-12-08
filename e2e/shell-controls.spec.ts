import { expect, test } from '@playwright/test';
import { TUNABLES } from '../src/config/tunables';

const sizes = {
  compact: { width: 360, height: 800 },
  expanded: { width: 1280, height: 800 },
} as const;

for (const [sizeClass, viewport] of Object.entries(sizes) as [keyof typeof sizes, { width: number; height: number }][]) {
  test.describe(`${sizeClass} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test(`UIX-047 ${sizeClass} bars are ${TUNABLES.layout.barHeightPx}px high and controls are touch-sized`, async ({ page }) => {
      await page.goto('/');
      for (const area of ['top', 'bottom']) {
        const box = await page.locator(`[data-area="${area}"]`).boundingBox();
        expect(Math.abs((box?.height ?? 0) - TUNABLES.layout.barHeightPx)).toBeLessThanOrEqual(1);
      }
      const boxes = await page
        .locator('app-frame button, app-frame input') // the bars and the tool strips
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0));
      expect(boxes.length).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(box.width).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
        expect(box.height).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
      }
    });
  });
}
