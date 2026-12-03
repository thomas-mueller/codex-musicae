import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { markPositions } from '../src/app/core/mark-positions';
import { expectDetectionDone, expectDetectionRunning, rerunDetection } from './support/detection';
import { createJump, markJunction, pressTool, systemEnd, tapJump } from './support/marks';
import { label, openScoreInOrganization, SCORE_BARS, SCORE_SYSTEMS } from './support/score';
import { RERUN_TIMEOUT_MS, SCROLL_TIMEOUT_MS } from './support/timing';

const SYSTEMS = SCORE_SYSTEMS;
// Junction j is the right end of system j and the left end of system j + 1; bar 3 of the standard score is junction 2.
const PAGE_BOTTOM_JUNCTION = 7; // the bottom of page 3
const MIDDLE_JUNCTION = 2;
const MIDDLE_BAR_INDEX = 3;
const LONG_PRESS_MARGIN_MS = 200;
const EMPTY_SPACE = { x: 5, y: 300 }; // the grey canvas left of the centered page

test.use({ viewport: { width: 1280, height: 800 } });

test('ORG-010 the bars layer stacks above every tile canvas', async ({ page }) => {
  await openScoreInOrganization(page);
  const { overlay, canvases } = await page.evaluate(() => {
    const z = (element: Element): number => Number(getComputedStyle(element).zIndex) || 0;
    const layer = globalThis.document.querySelector('.overlay');
    return { overlay: layer ? z(layer) : -1, canvases: Array.from(globalThis.document.querySelectorAll('app-page-tiles canvas')).map(z) };
  });
  expect(canvases.length).toBeGreaterThan(0);
  expect(overlay).toBeGreaterThan(Math.max(...canvases));
});

test('ORG-025 ORG-043 MRK-018 MRK-020 the stop, slide break, bookmark and start tools act on the ends of systems', async ({ page }) => {
  await openScoreInOrganization(page);
  const zones = page.getByTestId('mark-zone');
  const bar = page.getByTestId('org-bar').nth(MIDDLE_BAR_INDEX);
  await expect(zones).toHaveCount(0);
  await bar.click({ force: true }); // forced: a bar takes no pointer events
  await expect(page.getByTestId('selection-chip')).toHaveCount(0);

  await pressTool(page, 'stop');
  await expect(zones).toHaveCount(SYSTEMS);
  await expect(page.locator('[data-testid="mark-zone"][data-end="right"]')).toHaveCount(SYSTEMS);
  await systemEnd(page, MIDDLE_JUNCTION, 'right').click();
  await expect(bar.getByTestId('org-bar-stop-line')).toHaveCount(1);
  await pressTool(page, 'break');
  await systemEnd(page, MIDDLE_JUNCTION, 'right').click();
  await expect(bar.getByTestId('org-bar-break-line')).toHaveCount(1);
  await expect(page.getByTestId('break-marker')).toHaveCount(1);
  await expect(page.getByTestId('stop-marker')).toHaveCount(1);
  await expect(page.locator('[data-testid="system-label"][data-system="1"]')).toHaveText('1'); // ORG-028: the first system played
  await systemEnd(page, MIDDLE_JUNCTION, 'right').click(); // MRK-004: a second tap removes it
  await expect(bar.getByTestId('org-bar-break-line')).toHaveCount(0);

  for (const tool of ['bookmark', 'start'] as const) {
    await pressTool(page, tool);
    await expect(page.locator('[data-testid="mark-zone"][data-end="left"]')).toHaveCount(SYSTEMS);
    await expect(zones).toHaveCount(SYSTEMS);
  }
  await pressTool(page, 'start'); // ORG-044
  await expect(zones).toHaveCount(0);
  await page.getByTestId('org-viewer').click({ position: EMPTY_SPACE });
  await expect(page.getByTestId('selection-chip')).toHaveCount(0);
});

test('MRK-019 an active area covers the tuned share of its system at its end', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'jump');
  const left = (await systemEnd(page, 1, 'left').boundingBox())!;
  const right = (await systemEnd(page, 1, 'right').boundingBox())!;
  const systemWidth = right.x + right.width - left.x;
  expect(left.width).toBeCloseTo(systemWidth * TUNABLES.marks.endZoneRatio, 0);
  expect(right.width).toBeCloseTo(left.width, 0);
});

const marker = (page: Page, role: 'origin' | 'target') => page.locator(`[data-testid="jump-marker"][data-role="${role}"]`);
const MAX_LENGTH = TUNABLES.playingOrder.maxLength;
const { listArrow, passPrefix, breakSeparator, unknownNumber } = TUNABLES.layout;
const numberOrDash = (value: number | null): string => (value === null ? unknownNumber : String(value));
const jumpText = (previous: number | null, next: number | null, pass: number): string => `${numberOrDash(previous)} ${listArrow} ${numberOrDash(next)} ${passPrefix}${pass}`;
const systemLabel = (page: Page, system: number) => page.locator(`[data-testid="system-label"][data-system="${system}"]`);

test('MRK-021 ORG-016 ORG-018 ORG-020 create a jump, set the pass, see the markers on the systems, edit and delete it', async ({ page }) => {
  await openScoreInOrganization(page);
  const chip = page.getByTestId('selection-chip');
  await pressTool(page, 'jump');
  await systemEnd(page, PAGE_BOTTOM_JUNCTION, 'right').click();
  await expect(page.getByTestId('org-hint-bar')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('org-hint-bar')).toHaveCount(0);
  await expect(page.getByTestId('jump-marker')).toHaveCount(0);

  await tapJump(page, PAGE_BOTTOM_JUNCTION, 0);
  await expect(page.getByTestId('stepper-value')).toHaveText('1');

  // Pass 1: the jump is met after the 7th played system and the 8th one follows; both ends carry that label.
  const jump = { origin: PAGE_BOTTOM_JUNCTION, target: 0, pass: 1, id: 1 };
  const at = (pass: number) => markPositions({ jumps: [{ ...jump, pass }], breaks: [], stops: [] }, SYSTEMS, MAX_LENGTH).jumps.get(1);
  await expect(page.getByTestId('jump-marker')).toHaveCount(2); // one start, one end
  const reached = at(1)!;
  await expect(marker(page, 'origin').getByTestId('jump-marker-label')).toHaveText(jumpText(reached.previous, reached.next, 1));
  await expect(marker(page, 'target').getByTestId('jump-marker-label')).toHaveText(jumpText(reached.previous, reached.next, 1));
  // ORG-028: the jump back to the start plays the systems before it a second time.
  await expect(systemLabel(page, 1)).toHaveText(`1, ${PAGE_BOTTOM_JUNCTION + 1}`);

  // Pass 2 is never reached (junction 7 is arrived at once): no numbers.
  await page.getByTestId('stepper-plus').click();
  await expect(page.getByTestId('stepper-value')).toHaveText('2');
  await expect(marker(page, 'origin').getByTestId('jump-marker-label')).toHaveText(jumpText(at(2)?.previous ?? null, at(2)?.next ?? null, 2));

  await pressTool(page, 'jump'); // release the tool: markers take taps again
  await marker(page, 'origin').click();
  await expect(chip.getByTestId('chip-pass')).toBeVisible();
  await expect(chip.getByTestId('chip-change-target')).toBeVisible();
  await chip.getByTestId('chip-change-target').click();
  await systemEnd(page, MIDDLE_JUNCTION + 1, 'left').click();
  await expect(marker(page, 'origin')).toBeVisible(); // retargeted; the label depends on the playing order only

  await marker(page, 'origin').click();
  await chip.getByTestId('chip-delete').click();
  await expect(page.getByTestId('jump-marker')).toHaveCount(0);
});

test('MRK-022 MRK-024 a half-defined jump highlights the chosen end, asks for the other and offers it on the candidates', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'jump');
  await systemEnd(page, PAGE_BOTTOM_JUNCTION, 'right').click();
  await expect(page.getByTestId('mark-chosen')).toHaveCount(1);
  await expect(page.getByTestId('org-hint-bar')).toHaveAttribute('data-missing', 'target');
  await expect(page.locator('[data-testid="mark-zone"][data-end="right"]')).toHaveCount(0);
  // every system but the one directly after the start, the chosen system included
  await expect(page.locator('[data-testid="mark-zone"][data-end="left"]')).toHaveCount(SYSTEMS - 1);
  await expect(systemEnd(page, PAGE_BOTTOM_JUNCTION, 'left')).toHaveCount(1);
  await expect(systemEnd(page, PAGE_BOTTOM_JUNCTION + 1, 'left')).toHaveCount(0);
});

test('MRK-026 a tap on the chosen end or elsewhere and Escape cancel a half-defined jump', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'jump');
  const chosen = page.getByTestId('mark-chosen');
  const cancels = [
    // the highlight takes no pointer events: the click at its place lands on the page
    () => chosen.click({ force: true }),
    () => page.getByTestId('org-viewer').click({ position: EMPTY_SPACE }),
    () => page.keyboard.press('Escape'),
    () => page.getByTestId('org-hint-cancel').click(),
  ];
  for (const cancel of cancels) {
    await systemEnd(page, MIDDLE_JUNCTION, 'right').click();
    await expect(chosen).toHaveCount(1);
    await cancel();
    await expect(chosen).toHaveCount(0);
    await expect(page.getByTestId('org-hint-bar')).toHaveCount(0);
  }
  await expect(page.getByTestId('jump-marker')).toHaveCount(0);
});

test('MRK-025 the Display setting changes how the candidates fade', async ({ page }) => {
  await openScoreInOrganization(page);
  const settings = page.getByRole('button', { name: label('settings'), exact: true });
  const opacity = (system: number) => systemEnd(page, system, 'left').evaluate((zone) => Number(getComputedStyle(zone).opacity));
  const pick = async () => {
    await pressTool(page, 'jump');
    await systemEnd(page, 1, 'right').click();
  };
  const choose = async (value: 'linear' | 'exponential' | 'constant') => {
    await settings.click();
    await page.locator('[data-setting="candidateFading"] select').selectOption(value);
    await settings.click();
    await expect(page.getByTestId('org-viewer')).toBeVisible();
  };
  const { floor } = TUNABLES.marks.candidate;

  await pick(); // linear is the default
  await expect(systemEnd(page, SYSTEMS, 'left')).toHaveCount(1);
  expect(await opacity(1)).toBe(1);
  expect(await opacity(SYSTEMS)).toBeCloseTo(floor, 2);
  await choose('constant');
  await pick();
  expect(await opacity(SYSTEMS)).toBe(1);
  await choose('exponential');
  await pick();
  expect(await opacity(1)).toBe(1);
  expect(await opacity(SYSTEMS)).toBeCloseTo(floor, 2);
});

const scrollOf = (page: Page) => page.getByTestId('org-viewer').evaluate((viewer) => [viewer.scrollLeft, viewer.scrollTop]);

/** Every pair of marker chips is apart, and every chip lies on its page. */
async function expectApartAndOnPage(page: Page): Promise<void> {
  const faults = await page.locator('app-mark-markers').evaluateAll((layers) =>
    layers.flatMap((layer) => {
      const area = layer.getBoundingClientRect();
      const chips = Array.from(layer.querySelectorAll('[data-marker]'), (chip) => chip.getBoundingClientRect());
      return chips.flatMap((a, i) => [
        ...(a.left < area.left - 1 || a.right > area.right + 1 || a.top < area.top - 1 || a.bottom > area.bottom + 1 ? [`${i} off the page`] : []),
        ...chips.slice(i + 1).flatMap((b) => (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1 ? [`${i} overlaps`] : [])),
      ]);
    }),
  );
  expect(faults).toEqual([]);
}

test('MRK-029 MRK-031 MRK-034 MRK-035 MRK-053 every kind of mark shows its chip and line, and creating it does not scroll', async ({ page }) => {
  await openScoreInOrganization(page);
  const create = async (tool: 'bookmark' | 'start' | 'stop' | 'break', system: number, end: 'left' | 'right') => {
    await pressTool(page, tool);
    await systemEnd(page, system, end).scrollIntoViewIfNeeded();
    const before = await scrollOf(page);
    await systemEnd(page, system, end).click();
    await expect(page.getByTestId(`${tool}-marker`).first()).toBeVisible();
    expect(await scrollOf(page), tool).toEqual(before);
    if (tool === 'bookmark' || tool === 'break') {
      await pressTool(page, tool); // the start and stop tools release themselves (MRK-054)
    }
  };
  await create('start', 1, 'left');
  await create('bookmark', 1, 'left');
  await create('bookmark', 1, 'left');
  await create('break', MIDDLE_JUNCTION, 'right');
  await create('stop', PAGE_BOTTOM_JUNCTION, 'right');
  await expect(page.getByTestId('org-bar-start-line')).toHaveCount(1);
  await expect(page.getByTestId('org-bar-break-line')).toHaveCount(1);
  await expect(page.getByTestId('org-bar-stop-line')).toHaveCount(1);
  await expect(page.getByTestId('break-marker-label')).toContainText(breakSeparator);
  await expect(page.getByTestId('bookmark-marker')).toHaveCount(2);
  await expectApartAndOnPage(page);
});

test('MRK-029 creating a jump at the end of the file does not scroll', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'jump');
  await page.getByTestId('org-viewer').evaluate((viewer) => {
    viewer.scrollTop = viewer.scrollHeight;
  });
  const before = await scrollOf(page);
  const size = () => page.getByTestId('org-page-0').evaluate((element) => element.getBoundingClientRect().width);
  const width = await size();
  await systemEnd(page, SYSTEMS, 'right').click();
  expect(await scrollOf(page)).toEqual(before);
  await expect(page.getByTestId('org-hint-bar')).toBeVisible();
  expect(await size()).toBe(width); // the hint does not shrink the viewer, so the pages are not rescaled
  await systemEnd(page, SYSTEMS, 'left').click();
  await expect(page.getByTestId('stepper-value')).toBeVisible();
  expect(await scrollOf(page)).toEqual(before);
});

test('MRK-030 MRK-032 a long text of a jump wraps in its chip without covering another one', async ({ page }) => {
  await openScoreInOrganization(page);
  await createJump(page, PAGE_BOTTOM_JUNCTION, 0);
  await createJump(page, PAGE_BOTTOM_JUNCTION, MIDDLE_JUNCTION);
  const first = marker(page, 'origin').first();
  const height = (await first.boundingBox())!.height;
  await first.click();
  await page.getByTestId('chip-text').click();
  const text = 'Dal segno al coda, then back to the top and play it all once more';
  await page.getByTestId('mark-text-input').fill(text);
  await page.getByTestId('mark-text-input').press('Enter');
  await expect(first.getByTestId('jump-marker-label')).toContainText(text);
  expect((await first.boundingBox())!.height).toBeGreaterThan(height);
  await expectApartAndOnPage(page);
});

test('MRK-004 MRK-054 the stop tool releases itself, and a second stop replaces the first', async ({ page }) => {
  await openScoreInOrganization(page);
  for (const junction of [MIDDLE_JUNCTION, PAGE_BOTTOM_JUNCTION]) {
    await pressTool(page, 'stop');
    await systemEnd(page, junction, 'right').click();
    await expect(page.getByTestId('mark-zone')).toHaveCount(0);
    await expect(page.getByTestId('stop-marker')).toHaveCount(1);
    await expect(page.getByTestId('org-bar-stop-line')).toHaveCount(1);
  }
});

test('MRK-031 MRK-044 MRK-047 MRK-056 a start mark and a bookmark take a text, show in the list and are deleted from their chip', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'start');
  await systemEnd(page, 1, 'left').click();
  await pressTool(page, 'bookmark');
  await systemEnd(page, MIDDLE_JUNCTION, 'left').click();
  await pressTool(page, 'bookmark');
  await page.getByTestId('bookmark-marker').click();
  // MRK-056: the actions open beside the chip, from its left edge
  const chip = (await page.getByTestId('bookmark-marker').boundingBox())!;
  const actions = (await page.getByTestId('selection-chip').boundingBox())!;
  expect(Math.abs(actions.x - chip.x)).toBeLessThanOrEqual(1);
  expect(actions.y).toBeGreaterThan(chip.y);
  await page.getByTestId('chip-text').click();
  await page.getByTestId('mark-text-input').fill('Trio');
  await page.getByTestId('mark-text-input').press('Enter');
  await expect(page.getByTestId('bookmark-marker-label')).toContainText('Trio');

  await openOrganizationTool(page, 'markList');
  const entries = page.getByTestId('mark-list-entry');
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0)).toHaveAttribute('data-kind', 'start');
  await expect(entries.nth(1).getByTestId('mark-list-label')).toContainText(`${MIDDLE_JUNCTION} Trio`);
  await page.keyboard.press('Escape');

  for (const kind of ['bookmark', 'start']) {
    await page.getByTestId(`${kind}-marker`).click();
    await page.getByTestId('chip-delete').click();
    await expect(page.getByTestId(`${kind}-marker`)).toHaveCount(0);
  }
});

test('MRK-021 a jump can be chosen from its target to its start', async ({ page }) => {
  await openScoreInOrganization(page);
  await pressTool(page, 'jump');
  await systemEnd(page, 1, 'left').click();
  await expect(page.getByTestId('org-hint-bar')).toBeVisible();
  await systemEnd(page, PAGE_BOTTOM_JUNCTION, 'right').click();
  await expect(page.getByTestId('stepper-value')).toHaveText('1');
  await expect(page.getByTestId('jump-marker')).toHaveCount(2);
});

test('MRK-008 a second jump from the same system starts at pass 2', async ({ page }) => {
  await openScoreInOrganization(page);
  for (const [target, pass] of [[0, '1'], [MIDDLE_JUNCTION, '2']] as const) {
    await pressTool(page, 'jump');
    await tapJump(page, PAGE_BOTTOM_JUNCTION, target);
    await expect(page.getByTestId('stepper-value')).toHaveText(pass);
    await pressTool(page, 'jump'); // releasing the tool closes the stepper
  }
});

test('ORG-019 a long press on a marker scrolls to the other end of the jump', async ({ page }) => {
  await openScoreInOrganization(page);
  const viewer = page.getByTestId('org-viewer');
  await pressTool(page, 'jump');
  await systemEnd(page, 1, 'right').click();
  await viewer.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await systemEnd(page, SYSTEMS, 'left').click(); // picking works across pages
  await expect(page.getByTestId('stepper-value')).toHaveText('1');
  await pressTool(page, 'jump');
  await viewer.evaluate((element) => {
    element.scrollTop = 0;
  });
  // The start sits on system 1 at the top of the score, the end on the last system.
  const start = marker(page, 'origin');
  // Dispatched pointer events: Playwright's mouse API sends none on emulated-touch Firefox.
  await start.dispatchEvent('pointerdown');
  await page.waitForTimeout(TUNABLES.layout.longPressMs + LONG_PRESS_MARGIN_MS);
  await start.dispatchEvent('pointerup');
  await expect.poll(() => viewer.evaluate((element) => element.scrollTop), { timeout: SCROLL_TIMEOUT_MS }).toBeGreaterThan(0);
});

/** Expanded layouts show the organization tools in a strip; compact ones behind the organization FAB. */
async function openOrganizationTool(page: Page, key: string): Promise<void> {
  const fab = page.getByLabel(label('orgFab'), { exact: true });
  if (await fab.isVisible()) {
    await fab.click();
  }
  await page.getByLabel(label(key), { exact: true }).click();
}

test('ORG-021 the marks list shows jumps, slide breaks and stops in playing order and deletes each kind', async ({ page }) => {
  await openScoreInOrganization(page);
  // B: 2 -> 3 is created second but is met first in the playing order; A: 7 -> 0 follows; break at 4; stop at 9.
  await createJump(page, PAGE_BOTTOM_JUNCTION, 0);
  await createJump(page, MIDDLE_JUNCTION, 3);
  await markJunction(page, 'break', 4);
  await markJunction(page, 'stop', 9);

  await openOrganizationTool(page, 'markList');
  const entries = page.getByTestId('mark-list-entry');
  await expect(entries).toHaveCount(4);
  await expect(entries.evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset['kind']))).resolves.toEqual(['jump', 'break', 'jump', 'stop']);
  const jumps = [{ origin: PAGE_BOTTOM_JUNCTION, target: 0, pass: 1, id: 1 }, { origin: 2, target: 3, pass: 1, id: 2 }];
  const positions = markPositions({ jumps, breaks: [4], stops: [9] }, SYSTEMS, MAX_LENGTH);
  const jumpB = positions.jumps.get(2)!;
  const jumpA = positions.jumps.get(1)!;
  const cut = positions.breaks.get(4)!;
  const stop = positions.stops.get(9)!;
  const label = (index: number) => entries.nth(index).getByTestId('mark-list-label');
  await expect(label(0)).toHaveText(jumpText(jumpB.previous, jumpB.next, 1));
  await expect(label(1)).toHaveText(`${cut.previous} ${breakSeparator} ${cut.next}`);
  await expect(label(2)).toHaveText(jumpText(jumpA.previous, jumpA.next, 1));
  await expect(label(3)).toHaveText(String(stop.previous));
  await expect(page.getByTestId('mark-list')).not.toContainText(unknownNumber);

  for (const kind of ['stop', 'break', 'jump']) {
    await page.locator(`[data-testid="mark-list-entry"][data-kind="${kind}"]`).first().getByTestId('mark-list-delete').click();
  }
  await expect(entries).toHaveCount(1);
});

test('DET-025 DET-015 a rerun of all pages with unchanged system counts keeps the marks and the bars', async ({ page }) => {
  await openScoreInOrganization(page);
  const bars = page.getByTestId('org-bar');
  await createJump(page, PAGE_BOTTOM_JUNCTION, 0);
  const MARKERS_OF_ONE_JUMP = 2;
  await expect(page.getByTestId('jump-marker')).toHaveCount(MARKERS_OF_ONE_JUMP);

  await rerunDetection(page, 'all');
  await expect(page.getByTestId('detection-choice')).toHaveCount(0);
  await expectDetectionRunning(page); // the re-run shows in the page counter
  await expect(bars).toHaveCount(SCORE_BARS); // the old bars stay while it runs
  await expectDetectionDone(page, RERUN_TIMEOUT_MS);
  await expect(bars).toHaveCount(SCORE_BARS);
  await expect(page.getByTestId('jump-marker')).toHaveCount(MARKERS_OF_ONE_JUMP); // the same parameters give the same systems: the marks are kept
});

test('ORG-021 on a wide screen the marks list opens beside its button and stays clear of the scroll bar', async ({ page }) => {
  await openScoreInOrganization(page);
  const fab = page.getByLabel(label('orgFab'), { exact: true });
  test.skip(await fab.isVisible(), 'compact layouts show the marks list as a sheet');
  await markJunction(page, 'stop', 1); // the button is grayed out while there is no mark
  const button = page.getByLabel(label('markList'), { exact: true });
  await button.click();
  const panel = page.getByTestId('mark-list-panel');
  await expect(panel).toBeVisible();
  const buttonBox = (await button.boundingBox())!;
  const panelBox = (await panel.boundingBox())!;
  const viewer = page.getByTestId('org-viewer');
  const viewerBox = (await viewer.boundingBox())!;
  const scrollbarWidth = await viewer.evaluate((element) => element.offsetWidth - element.clientWidth);
  const strip = TUNABLES.layout.toolStripSide;
  if (strip === 'left') {
    expect(panelBox.x).toBeGreaterThanOrEqual(buttonBox.x + buttonBox.width - 1); // right of its button
  } else {
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(buttonBox.x + 1); // left of its button
  }
  expect(panelBox.y).toBeGreaterThanOrEqual(buttonBox.y - 1); // starts at the height of its button
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(viewerBox.x + viewerBox.width - scrollbarWidth + 1); // clear of the scroll bar
});
