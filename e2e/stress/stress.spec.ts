/*
 * TST-017: seeded random stress tests. Page jumps, scrolling, zooming, mode switches and file switches, in quick succession
 * and while detection still runs; after each sequence the tiles settle and none on screen may be blank or out of place.
 *
 * Normal run: the seeds of `short` and the `regressions` of seeds.json. STRESS=1: `full` seeds, STRESS_SEEDS to choose how
 * many. A seed that fails is printed; add it to `regressions` with what it showed.
 */
import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../../src/config/tunables';
import { seededRandom, type SeededRandom } from '../../src/testing/seeded-random';
import { openPdfBytes } from '../support/corpus';
import { leavePresentationWithEscape } from '../support/fullscreen';
import { enterFullScreen } from '../support/modes';
import { label } from '../support/score';
import { load, openScoreWithProbe, settleTiles, tileViolations } from '../support/tiles';
import { scaled } from '../support/timing';

interface Seeds {
  short: number[];
  full: number;
  regressions: { seed: number; found: string }[];
}

const SEEDS = JSON.parse(readFileSync('e2e/stress/seeds.json', 'utf8')) as Seeds;
/** A second file of the corpus (fetched by scripts/corpus.mjs); without it there are no file switches. */
const SECOND_PDF = 'e2e/corpus/cache/IMSLP914565-PMLP5176-mozart_serenade_k.525_wpv.pdf';
const STRESS_TIMEOUT_MS = scaled(600_000);
const SEQUENCES = 5;
const MIN_ACTIONS = 3;
const MORE_ACTIONS = 5;
const NOTCH = 100;
const MAX_NOTCHES = 8;
const MAX_SCROLL = 3000;
const MAX_STEPS = 4;
/** Pauses between actions: none, within the zoom settle time, or beyond it. */
const PAUSES_MS = [0, 80, TUNABLES.rendering.zoomSettleMs + 50, 700];

const seeds = (): number[] => {
  if (process.env['STRESS'] !== '1') {
    return SEEDS.short;
  }
  const count = Number(process.env['STRESS_SEEDS'] ?? SEEDS.full);
  return Array.from({ length: count }, (_, i) => i + 1);
};

type Mode = 'organization' | 'presentation';

interface State {
  mode: Mode;
  readonly files: number;
}

const button = (page: Page, key: string) => page.getByRole('button', { name: label(key), exact: true });

/** One random action; returns what it did, for the report of a failure. */
async function act(page: Page, random: SeededRandom, state: State): Promise<string> {
  const kind = random.below(state.files > 1 ? 5 : 4);
  const sign = random.chance(0.5) ? 1 : -1;
  if (kind === 0) {
    const key = ['PageDown', 'PageUp', 'Home', 'End'][random.below(4)]!;
    const times = 1 + random.below(MAX_STEPS);
    for (let i = 0; i < times; i++) {
      await page.keyboard.press(key);
    }
    return `${key} x${times}`;
  }
  const box = (await page.locator('app-canvas-area .content').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  if (kind === 1) {
    const dx = random.below(2 * MAX_SCROLL) - MAX_SCROLL;
    const dy = random.below(2 * MAX_SCROLL) - MAX_SCROLL;
    await page.mouse.wheel(dx, dy);
    return `scroll ${dx},${dy}`;
  }
  if (kind === 2) {
    const notches = 1 + random.below(MAX_NOTCHES);
    await page.keyboard.down('Control');
    for (let i = 0; i < notches; i++) {
      await page.mouse.wheel(0, sign * NOTCH);
    }
    await page.keyboard.up('Control');
    return `zoom ${sign < 0 ? 'in' : 'out'} x${notches}`;
  }
  if (kind === 3) {
    state.mode = state.mode === 'organization' ? 'presentation' : 'organization';
    await (state.mode === 'presentation' ? enterFullScreen(page) : leavePresentationWithEscape(page));
    return `mode ${state.mode}`;
  }
  if (state.mode === 'presentation') {
    return 'no file buttons in full screen';
  }
  const key = sign < 0 ? 'previousFile' : 'nextFile';
  const target = button(page, key);
  if (await target.isEnabled()) {
    await target.click();
  }
  return key;
}

async function stress(page: Page, seed: number): Promise<void> {
  const random = seededRandom(seed);
  await openScoreWithProbe(page);
  let files = 1;
  if (existsSync(SECOND_PDF)) {
    await openPdfBytes(page, 'second.pdf', readFileSync(SECOND_PDF));
    files++;
  }
  const state: State = { mode: 'organization', files };
  const done: string[] = [];
  const measured = { settleMs: 0, queue: 0, bytes: 0 };
  for (let sequence = 1; sequence <= SEQUENCES; sequence++) {
    const actions = MIN_ACTIONS + random.below(MORE_ACTIONS);
    for (let i = 0; i < actions; i++) {
      done.push(await act(page, random, state));
      await page.waitForTimeout(PAUSES_MS[random.below(PAUSES_MS.length)]!);
      measured.bytes = Math.max(measured.bytes, (await load(page)).bytes);
    }
    const told = `seed ${seed}, sequence ${sequence}: ${done.join('; ')}`;
    measured.settleMs = Math.max(measured.settleMs, await settleTiles(page, scaled(TUNABLES.budgets.stressSettleMs)));
    const now = await load(page);
    measured.queue = now.queue.peakQueued;
    measured.bytes = Math.max(measured.bytes, now.bytes);
    expect(await tileViolations(page), told).toEqual([]);
    done.push('|');
  }
  console.log(`stress seed ${seed}: ${JSON.stringify(measured)}`);
  expect(measured.queue, `seed ${seed}: queue length`).toBeLessThanOrEqual(TUNABLES.budgets.stressMaxQueueLength);
  expect(measured.bytes, `seed ${seed}: bitmap bytes`).toBeLessThanOrEqual(TUNABLES.budgets.stressMaxBitmapBytes);
}

test.use({ viewport: { width: 1280, height: 800 } });
test.setTimeout(STRESS_TIMEOUT_MS);
test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName === 'firefox' || testInfo.project.name !== browserName, 'stress runs: desktop Chromium and WebKit');
});

for (const seed of seeds()) {
  test(`TST-017 NFR-022 stress seed ${seed}`, async ({ page }) => {
    await stress(page, seed);
  });
}

for (const { seed, found } of SEEDS.regressions) {
  test(`TST-017 NFR-021 NFR-022 regression seed ${seed}: ${found}`, async ({ page }) => {
    test.skip(!existsSync(SECOND_PDF), 'the sequence of a seed needs the second file of the corpus');
    await stress(page, seed);
  });
}
