import { expect, type Locator } from '@playwright/test';

/*
 * Long presses are held until their result shows, not for a fixed time: a busy page can handle a timed release before its
 * own overdue long-press timer, and the press is then lost (WebKit in CI).
 */

/** Holds the mouse button on `target` until `result` passes (UIX-022). */
export async function holdMouseUntil(target: Locator, result: () => Promise<void>): Promise<void> {
  await expect(target).toBeEnabled();
  await target.hover();
  await target.page().mouse.down();
  await result();
  await target.page().mouse.up();
}

/** The same with dispatched pointer events: Playwright's mouse API sends none on emulated-touch Firefox. */
export async function holdPointerUntil(target: Locator, result: () => Promise<void>): Promise<void> {
  await target.dispatchEvent('pointerdown');
  await result();
  await target.dispatchEvent('pointerup');
}
