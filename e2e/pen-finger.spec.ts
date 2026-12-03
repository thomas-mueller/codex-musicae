import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { label, openScoreInAnnotation, openScoreInOrganization } from './support/score';

test.use({ viewport: { width: 1600, height: 700 } });

const GRACE_MARGIN_MS = 50;
const SWIPE_FRACTION = 0.4;
const SWIPE_STEPS = 4;
const PINCH_START = 60;
const PINCH_END = 240;
const PAN_PX = 120;
const TOUCH_STEP_MS = 20;
const PEN_ID = 11;
const TOUCH_A = 21;
const TOUCH_B = 22;

type Kind = 'pen' | 'touch';
interface Step {
  readonly type: string;
  readonly kind: Kind;
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly buttons?: number;
  /** Real time to wait before the event. */
  readonly waitMs?: number;
}

const stage = (page: Page) => page.locator('app-canvas-area .content');
const indicator = (page: Page) => page.locator('app-bottom-bar .indicator');
const undoButton = (page: Page) => page.getByRole('button', { name: label('undo'), exact: true });
const penButton = (page: Page) => page.getByRole('button', { name: label('pen'), exact: true });

/** Synthetic pointer events on the stage, in order, inside one page call (their timestamps are real time). */
async function fire(page: Page, steps: readonly Step[]): Promise<void> {
  await stage(page).evaluate(async (element, list) => {
    for (const s of list) {
      if (s.waitMs) {
        await new Promise((resolve) => setTimeout(resolve, s.waitMs));
      }
      element.dispatchEvent(
        new PointerEvent(s.type, {
          pointerType: s.kind,
          pointerId: s.id,
          clientX: s.x,
          clientY: s.y,
          buttons: s.buttons ?? 0,
          button: 0,
          isPrimary: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
  }, steps);
}

async function geometry(page: Page) {
  const area = (await stage(page).boundingBox())!;
  const slide = (await page.getByTestId('slide-canvas').boundingBox())!;
  return { area, slide, y: slide.y + slide.height * 0.25, left: slide.x + slide.width * 0.2 };
}

/** A pen that came and went; it is not near any more once the grace period has passed. */
async function usePen(page: Page): Promise<void> {
  const g = await geometry(page);
  await fire(page, [
    { type: 'pointermove', kind: 'pen', id: PEN_ID, x: g.left, y: g.y },
    { type: 'pointerleave', kind: 'pen', id: PEN_ID, x: g.left, y: g.y },
  ]);
  await page.waitForTimeout(TUNABLES.stylus.palmRejectionGraceMs + GRACE_MARGIN_MS);
}

function dragSteps(kind: Kind, id: number, from: { x: number; y: number }, dx: number, waitMs = 0): Step[] {
  const steps: Step[] = [{ type: 'pointerdown', kind, id, x: from.x, y: from.y, buttons: 1, waitMs }];
  for (let i = 1; i <= SWIPE_STEPS; i++) {
    steps.push({ type: 'pointermove', kind, id, x: from.x + (dx * i) / SWIPE_STEPS, y: from.y, buttons: 1 });
  }
  steps.push({ type: 'pointerup', kind, id, x: from.x + dx, y: from.y });
  return steps;
}

async function expectDrawn(page: Page, drawn: boolean): Promise<void> {
  if (drawn) {
    await expect(undoButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  } else {
    await expect(undoButton(page)).toHaveAttribute('aria-disabled', 'true');
  }
}

async function undo(page: Page): Promise<void> {
  await undoButton(page).click();
  await expectDrawn(page, false);
}

async function startWithPen(page: Page): Promise<number> {
  const n = await openScoreInAnnotation(page);
  await penButton(page).click();
  await expect(penButton(page)).toHaveAttribute('aria-pressed', 'true');
  return n;
}

const slideTransform = (page: Page): Promise<string> => page.getByTestId('slide').evaluate((el) => (el as HTMLElement).style.transform);
const zoomOf = async (page: Page): Promise<number> => Number(/scale\(([\d.]+)\)/.exec(await slideTransform(page))?.[1] ?? 1);

/** Two touches at `y`, `from` apart around `x`, moved to `to` apart around (x + dx, y + dy). */
function twoFingerSteps(x: number, y: number, from: number, to: number, dx = 0, dy = 0): Step[] {
  const finger = (type: string, id: number, side: 1 | -1, distance: number, moved: boolean): Step => ({
    type,
    kind: 'touch',
    id,
    x: x + (side * distance) / 2 + (moved ? dx : 0),
    y: y + (moved ? dy : 0),
    buttons: type === 'pointerup' ? 0 : 1,
  });
  return [
    finger('pointerdown', TOUCH_A, -1, from, false),
    finger('pointerdown', TOUCH_B, 1, from, false),
    finger('pointermove', TOUCH_A, -1, to, true),
    finger('pointermove', TOUCH_B, 1, to, true),
    finger('pointerup', TOUCH_B, 1, to, true),
    finger('pointerup', TOUCH_A, -1, to, true),
  ];
}

desktopTest('ANN-018 ANN-019 with the pen tool a touch draws, also after a pen was used', async ({ page }) => {
  await startWithPen(page);
  const g = await geometry(page);
  const from = { x: g.left, y: g.y };
  await fire(page, dragSteps('touch', TOUCH_A, from, g.slide.width * 0.3));
  await expectDrawn(page, true);
  await undo(page);
  await usePen(page);
  await fire(page, dragSteps('touch', TOUCH_A, from, g.slide.width * 0.3));
  await expectDrawn(page, true);
});

desktopTest('ANN-018 the pen draws, and a touch after it draws as well', async ({ page }) => {
  await startWithPen(page);
  const g = await geometry(page);
  const from = { x: g.left, y: g.y };
  await fire(page, dragSteps('pen', PEN_ID, from, g.slide.width * 0.3));
  await expectDrawn(page, true);
  await undo(page);
  await fire(page, dragSteps('touch', TOUCH_A, from, g.slide.width * 0.3, TUNABLES.stylus.palmRejectionGraceMs + GRACE_MARGIN_MS));
  await expectDrawn(page, true);
});

desktopTest('STY-004 a touch within the grace period after pen-up is ignored', async ({ page }) => {
  await startWithPen(page);
  await usePen(page);
  const g = await geometry(page);
  await fire(page, [
    { type: 'pointerdown', kind: 'pen', id: PEN_ID, x: g.left, y: g.y },
    { type: 'pointercancel', kind: 'pen', id: PEN_ID, x: g.left, y: g.y },
    ...dragSteps('touch', TOUCH_A, { x: g.left, y: g.y }, g.slide.width * 0.3),
  ]);
  await expectDrawn(page, false);
});

desktopTest('ANN-018 with the pen tool two fingers zoom and pan and draw nothing', async ({ page }) => {
  await startWithPen(page);
  const g = await geometry(page);
  const x = g.area.x + g.area.width / 2;
  await fire(page, twoFingerSteps(x, g.y, PINCH_START, PINCH_END));
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(1);
  const zoomed = await slideTransform(page);
  const zoom = await zoomOf(page);
  await fire(page, twoFingerSteps(x, g.y, PINCH_START, PINCH_START, -PAN_PX));
  await expect.poll(() => slideTransform(page)).not.toBe(zoomed);
  expect(await zoomOf(page)).toBeCloseTo(zoom);
  await expectDrawn(page, false);
  await expect(penButton(page)).toHaveAttribute('aria-pressed', 'true');
});

desktopTest('NAV-008 ANN-018 without a tool a touch tap and a swipe turn the slide and draw nothing', async ({ page }) => {
  const n = await openScoreInAnnotation(page);
  const g = await geometry(page);
  const right = g.area.x + g.area.width * 0.9;
  await fire(page, [
    { type: 'pointerdown', kind: 'touch', id: TOUCH_A, x: right, y: g.y, buttons: 1 },
    { type: 'pointerup', kind: 'touch', id: TOUCH_A, x: right, y: g.y },
  ]);
  await expect(indicator(page)).toHaveText(`2 / ${n}`);
  await fire(page, dragSteps('touch', TOUCH_A, { x: g.area.x + g.area.width * 0.7, y: g.y }, -g.area.width * SWIPE_FRACTION));
  await expect(indicator(page)).toHaveText(`3 / ${n}`);
  await expectDrawn(page, false);
});

const orgScrollTop = (page: Page): Promise<number> => page.getByTestId('org-viewer').evaluate((el) => el.scrollTop);
const pageWidth = async (page: Page): Promise<number> => (await page.getByTestId('org-page-0').boundingBox())!.width;

desktopTest('NAV-028 in organization mode two fingers pan and zoom the pages', async ({ page }) => {
  await openScoreInOrganization(page);
  const area = (await stage(page).boundingBox())!;
  const x = area.x + area.width / 2;
  const y = area.y + area.height / 2;
  await fire(page, twoFingerSteps(x, y, PINCH_START, PINCH_START, 0, -PAN_PX));
  await expect.poll(() => orgScrollTop(page)).toBeCloseTo(PAN_PX, 0);
  const before = await pageWidth(page);
  await fire(page, twoFingerSteps(x, y, PINCH_START, PINCH_END));
  await expect.poll(() => pageWidth(page)).toBeGreaterThan(before);
});

test.describe('real touch input (Chromium)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'CDP touch input');

  // Synthetic events never scroll natively: only this shows that the browser leaves two fingers to the app.
  test('NAV-028 in organization mode a two-finger drag pans without the browser taking the touches over', async ({ page }) => {
    await openScoreInOrganization(page);
    const area = (await stage(page).boundingBox())!;
    const x = area.x + area.width / 2;
    const y = area.y + area.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const points = (dy: number) => [{ x: x - PINCH_START, y: y + dy, id: 1 }, { x: x + PINCH_START, y: y + dy, id: 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) });
    for (let i = 1; i <= SWIPE_STEPS; i++) {
      await page.waitForTimeout(TOUCH_STEP_MS);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points((-PAN_PX * i) / SWIPE_STEPS) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => orgScrollTop(page)).toBeCloseTo(PAN_PX, 0);
  });
});
