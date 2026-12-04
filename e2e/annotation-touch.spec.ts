import { expect, test, type Page } from '@playwright/test';

import { at, button, savedCopy, openPaid, ROW } from './support/annotations';
import { PAID_URL } from './support/editions';
import { label } from './support/score';

// The smoke subset of the annotation tools: it runs on the touch devices too, with dispatched touch events as smoke-flow does.
test.use({ baseURL: PAID_URL });

// The eraser hits at the sampled points only: close enough ones that a wide slide leaves no stamp between two.
const STEPS = 40;
const BELOW = ROW + 0.1;

/** One finger from `from` to `to` on the element under the start; a tap when both are the same. */
async function touch(page: Page, from: { x: number; y: number }, to = from): Promise<void> {
  await page.evaluate(
    ({ a, b, steps }) => {
      const target = globalThis.document.elementFromPoint(a.x, a.y)!;
      const fire = (type: string, x: number, y: number, buttons: number): void => {
        target.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, buttons }));
      };
      fire('pointerdown', a.x, a.y, 1);
      if (a.x !== b.x || a.y !== b.y) {
        for (let i = 1; i <= steps; i++) {
          fire('pointermove', a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, 1);
        }
      }
      fire('pointerup', b.x, b.y, 0);
    },
    { a: from, b: to, steps: STEPS },
  );
}

/**
 * Whether a note went down on the slide. A slide stacks crops of several pages and where they meet depends on the screen, so
 * the move may end on a later page; on one page a smaller height in user space is lower.
 */
function wentDown(now: { pageIndex: number; at: { y: number } }, before: { pageIndex: number; at: { y: number } }): boolean {
  return now.pageIndex > before.pageIndex || (now.pageIndex === before.pageIndex && now.at.y < before.at.y);
}

/** Compact layouts keep the tools behind the tools button. */
async function selectTool(page: Page, key: 'text' | 'stamp' | 'mover' | 'eraser'): Promise<void> {
  const tool = button(page, key);
  const compact = !(await tool.isVisible());
  if (compact) {
    await page.getByRole('button', { name: label('toolFab'), exact: true }).click();
  }
  await tool.click();
  await expect(tool).toHaveAttribute('aria-pressed', 'true');
  if (compact) {
    await page.keyboard.press('Escape');
    await expect(tool).toBeHidden();
  }
}

test('ANN-032 ANN-040 ANN-052 ANN-054 @smoke a finger places a stamp, not twice on the same spot, types a text and moves both', async ({ page }) => {
  await openPaid(page);
  await selectTool(page, 'stamp');
  await touch(page, await at(page, 0.3));
  await touch(page, await at(page, 0.3));
  await selectTool(page, 'text');
  await touch(page, await at(page, 0.6));
  await page.keyboard.type('mf');
  await touch(page, await at(page, 0.9, 0.8));
  const placed = await savedCopy(page);
  expect([placed.stamps.length, placed.texts.length]).toEqual([1, 1]);

  await selectTool(page, 'mover');
  await touch(page, await at(page, 0.3), await at(page, 0.3, BELOW));
  await touch(page, await at(page, 0.61), await at(page, 0.61, BELOW));
  const moved = await savedCopy(page);
  expect(wentDown(moved.stamps[0]!.note, placed.stamps[0]!.note)).toBe(true);
  expect(wentDown(moved.texts[0]!.note, placed.texts[0]!.note)).toBe(true);

  await selectTool(page, 'eraser');
  await touch(page, await at(page, 0.28, BELOW), await at(page, 0.66, BELOW));
  const erased = await savedCopy(page);
  expect([erased.stamps.length, erased.texts.length]).toEqual([0, 0]);
});
