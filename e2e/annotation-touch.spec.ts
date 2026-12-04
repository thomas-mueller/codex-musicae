import { expect, test, type Page } from '@playwright/test';

import { at, button, savedCopy, openPaid, ROW } from './support/annotations';
import { PAID_URL } from './support/editions';
import { label } from './support/score';

// The smoke subset of the annotation tools: it runs on the touch devices too, with dispatched touch events as smoke-flow does.
test.use({ baseURL: PAID_URL });

const STEPS = 10;
// A short move: on a portrait tablet a longer one leaves the crop of the page, and heights of two pages do not compare.
const BELOW = ROW + 0.05;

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
  expect(moved.stamps[0]!.note.at.y).toBeLessThan(placed.stamps[0]!.note.at.y);
  expect(moved.texts[0]!.note.at.y).toBeLessThan(placed.texts[0]!.note.at.y);

  await selectTool(page, 'eraser');
  await touch(page, await at(page, 0.28, BELOW), await at(page, 0.66, BELOW));
  const erased = await savedCopy(page);
  expect([erased.stamps.length, erased.texts.length]).toEqual([0, 0]);
});
