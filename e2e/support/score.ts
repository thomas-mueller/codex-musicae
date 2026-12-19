import { existsSync, readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

import { DETECTION_TIMEOUT_MS, FILE_CHOOSER_TIMEOUT_MS } from './timing';
import { applyDeviceClass } from './device';
import { leavePresentationWithEscape } from './fullscreen';
import { enterFullScreen } from './modes';
import { TUNABLES } from '../../src/config/tunables';

const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { a11y: Record<string, string> };

/** The accessible name of an icon button (a11y.<key> in the translation file). */
export const label = (key: string): string => en.a11y[key] as string;

/** The standard test score (V2-M2 S4, listed in urls.txt again in V2-M18): a real scan from the corpus; its expected counts are those of its entry in e2e/corpus/expected.json. */
export const SCORE_NAME = 'IMSLP799145-PMLP14377-tiff2pdf_-2.pdf';
/** The score is listed in e2e/corpus/urls.txt, so it is in the download cache; a missing file fails every test that needs it (it is never skipped). */
export const SCORE_PATH = `e2e/corpus/cache/${SCORE_NAME}`;
if (!existsSync(SCORE_PATH)) {
  throw new Error(`the standard test score ${SCORE_PATH} is missing: run \`npm run corpus\` once (it downloads the PDFs of e2e/corpus/urls.txt)`);
}
export const scoreBytes = readFileSync(SCORE_PATH);
/** Systems per page: from the entry of the score in expected.json (page 1 has one system, page 2 none, pages 3 to 5 six each). */
export const SCORE_SYSTEMS_PER_PAGE: number[] = (
  JSON.parse(readFileSync('e2e/corpus/expected.json', 'utf8')) as { file: string; systemsPerPage: number[] }[]
).find((entry) => entry.file === SCORE_NAME)?.systemsPerPage ?? [];
export const SCORE_PAGES = SCORE_SYSTEMS_PER_PAGE.length;
export const SCORE_SYSTEMS = SCORE_SYSTEMS_PER_PAGE.reduce((sum, count) => sum + count, 0);
/**
 * Bars after detection, measured in the app (the detection-bars spec checks it): the 20 junctions of 19 systems, and the three junctions at a page change
 * (1 -> 3, 3 -> 4, 4 -> 5) have two bars. Page 1 has bars 0 and 1, page 3 bars 2 to 8, page 4 bars 9 to 15, page 5 bars 16 to 22.
 */
export const SCORE_BARS = 23;

/** Forces the <input type="file"> path in every engine. Call before `page.goto`. */
export async function forceFileInput(page: Page): Promise<void> {
  await applyDeviceClass(page);
  await page.addInitScript(() => {
    delete (globalThis as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker;
  });
}

export async function openScore(page: Page, name = 'score.pdf'): Promise<void> {
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await page.getByRole('button', { name: label('openFile'), exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'application/pdf', buffer: scoreBytes });
}

/** Shows the pages: the mode every file opens in (FIL-048); from full screen mode with Escape. */
export async function enterOrganization(page: Page): Promise<void> {
  if ((await page.locator('app-shell').getAttribute('data-mode')) === 'presentation') {
    await leavePresentationWithEscape(page);
  }
  await expect(page.getByTestId('org-viewer')).toBeVisible({ timeout: DETECTION_TIMEOUT_MS });
}

export async function waitForBars(page: Page, count = SCORE_BARS): Promise<void> {
  await expect(page.getByTestId('org-bar')).toHaveCount(count, { timeout: DETECTION_TIMEOUT_MS });
}

/** Opens the app and the standard score, and waits until detection has produced all bars. */
export async function openScoreInOrganization(page: Page): Promise<void> {
  await forceFileInput(page);
  await page.goto('/');
  await openScore(page);
  await enterOrganization(page);
  await waitForBars(page);
}

/** Opens the app and the standard score, waits for all slides and enters full screen mode on the first one. */
export async function openScoreInFullScreen(page: Page): Promise<number> {
  await forceFileInput(page);
  await page.goto('/');
  await openScore(page);
  const count = await waitForFinalSlideCount(page);
  await enterFullScreen(page);
  return count;
}

/** What carries the number of slides, once detection is complete: the pages, or full screen mode. */
export const SLIDE_COUNT = '[data-testid="org-viewer"][data-slides], app-presentation-view[data-slides]';

/** Waits until detection is complete and returns the number of slides. */
export async function waitForFinalSlideCount(page: Page): Promise<number> {
  // Before the pages of the document are known the count can show as 0 and go away again: wait for one that is not 0. It is
  // read without waiting for the element, which the poll does.
  const read = async () => (await page.locator(SLIDE_COUNT).evaluateAll((found) => Number(found[0]?.getAttribute('data-slides') ?? 0)));
  await expect.poll(read, { timeout: DETECTION_TIMEOUT_MS }).toBeGreaterThan(0);
  return slideCount(page);
}

/** Full screen mode: the slide on screen, counted from 1. */
export async function expectSlide(page: Page, slide: number): Promise<void> {
  await expect(page.locator('app-presentation-view')).toHaveAttribute('data-slide', String(slide));
}

const MS_PER_S = 1000;

/** NAV-025: full screen mode drops a key or click that follows a slide change within its dead time. */
export async function pastDeadTime(page: Page): Promise<void> {
  await page.waitForTimeout(TUNABLES.navigation.deadTime.defaultSec * MS_PER_S);
}

/** The number of slides of the file on screen; NaN while it is being detected. */
export async function slideCount(page: Page): Promise<number> {
  return Number((await page.locator(SLIDE_COUNT).getAttribute('data-slides')) ?? NaN);
}
