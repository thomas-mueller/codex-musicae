import { expect, type Page } from '@playwright/test';

import { enterOrganization, label, pastDeadTime } from '../support/score';
import { installSlideChangeTimer, PERF_WAIT_MS, recordedSlideChanges } from './support';

// Actions the performance specs share (budgets, render profile, load suite): stepping through slides, drawing a stroke, reading the JS heap.

export const SETTLE_MS = 300;
export const GC_SETTLE_MS = 200;
const BYTES_PER_KIB = 1024;
export const BYTES_PER_MIB = BYTES_PER_KIB * BYTES_PER_KIB;
export const NEXT_KEY = 'PageDown';
export const PREVIOUS_KEY = 'PageUp';
export const STROKE_POINTS = 200;

/** Full screen mode: the slide on screen, counted from 1. */
export const currentSlide = async (page: Page): Promise<number> => Number(await page.locator('app-presentation-view').getAttribute('data-slide'));

/** The first page whole on screen, to draw on: leaving full screen mode zooms the pages to the slide (ORG-056). */
export async function showFirstPage(page: Page): Promise<void> {
  await enterOrganization(page);
  await page.getByRole('button', { name: label('zoomLevel'), exact: true }).click();
  await page.getByTestId('zoom-fit-page').click();
  await page.keyboard.press('Home');
}

/** A stroke of `STROKE_POINTS` pointer moves. */
export async function drawStroke(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: STROKE_POINTS });
  await page.mouse.up();
}

/** JS heap in MiB after a garbage collection (decoded bitmaps live outside the JS heap and are not included). */
export async function heapMib(page: Page): Promise<number> {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('HeapProfiler.collectGarbage');
    await session.send('Performance.enable');
    await page.waitForTimeout(GC_SETTLE_MS);
    const { metrics } = (await session.send('Performance.getMetrics')) as { metrics: { name: string; value: number }[] };
    return (metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? Number.NaN) / BYTES_PER_MIB;
  } finally {
    await session.detach();
  }
}

/** Presses `key` `count` times, waiting for each change; returns the key-to-frame time of every change. */
export async function press(page: Page, key: string, step: 1 | -1, count: number): Promise<number[]> {
  await installSlideChangeTimer(page);
  for (let i = 0; i < count; i++) {
    await pastDeadTime(page); // NAV-025; the neighbors are prefetched meanwhile (NFR-001)
    const before = await currentSlide(page);
    await page.keyboard.press(key);
    await expect.poll(() => currentSlide(page), { timeout: PERF_WAIT_MS }).toBe(before + step);
  }
  await expect.poll(async () => (await recordedSlideChanges(page)).length, { timeout: PERF_WAIT_MS }).toBeGreaterThanOrEqual(count);
  return recordedSlideChanges(page);
}

/** Presses Next `count` times, waiting for each change and for the neighbors to be prefetched; returns the page's timings. */
export const pressNext = (page: Page, count: number): Promise<number[]> => press(page, NEXT_KEY, 1, count);
