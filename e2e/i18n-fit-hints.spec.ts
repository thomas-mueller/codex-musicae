import { expect, test, type Page } from '@playwright/test';

import { HINT_IDS } from '../src/app/core/hints';
import { TUNABLES } from '../src/config/tunables';
import { detectionTool } from './support/detection';
import { cutTexts, serveLongTexts } from './support/fit';
import { holdMouseUntil } from './support/long-press';
import { openTools } from './support/overlays';
import { forceFileInput, scoreBytes } from './support/score';
import { DETECTION_TIMEOUT_MS, FILE_CHOOSER_TIMEOUT_MS, NEGATIVE_SETTLE_MS } from './support/timing';

// I18-006 for the hint bubbles and the parameter popup, in every language (the pages and dialogs: i18n-fit.spec.ts)
type Texts = { a11y: Record<string, string>; hints: Record<string, string> };

const LANGUAGES = [
  ['en', 'en-US'],
  ['de', 'de-DE'],
  ['es', 'es-ES'],
  ['fr', 'fr-FR'],
  ['it', 'it-IT'],
  ['pt-BR', 'pt-BR'],
  ['nl', 'nl-NL'],
] as const;
const DESKTOP_PROJECTS = ['chromium', 'firefox', 'webkit'];

// the language file is replaced by a route, which a service worker would bypass; here the hints are on (the config switches them off)
test.use({ serviceWorkers: 'block', storageState: { cookies: [], origins: [] } });

const bubble = (page: Page) => page.getByTestId('hint-bubble');

async function start(page: Page, language: string): Promise<Texts> {
  const long = (await serveLongTexts(page, language)) as unknown as Texts;
  await forceFileInput(page);
  await page.goto('/');
  await expect(bubble(page)).toContainText(long.hints['openFile']!);
  return long;
}

// a control at the end of a scrolled sheet can stay a fraction of a pixel short of the edge
const SCROLLED_RATIO = 0.98;

/** `scrolls`: the box is a sheet that scrolls in a low window; its controls must be reachable and fit, the box itself only its width. */
async function expectFits(page: Page, testId: string, what: string, scrolls = false): Promise<void> {
  const box = page.locator(`[data-testid="${testId}"]`);
  if (scrolls) {
    const { left, right } = (await box.evaluate((element) => element.getBoundingClientRect().toJSON())) as { left: number; right: number };
    expect(left, what).toBeGreaterThanOrEqual(0);
    expect(right, what).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  for (const element of await page.locator(`${scrolls ? '' : `[data-testid="${testId}"], `}[data-testid="${testId}"] button`).all()) {
    await element.scrollIntoViewIfNeeded();
    await expect(element).toBeInViewport({ ratio: scrolls ? SCROLLED_RATIO : 1 });
  }
  expect(await cutTexts(page, `[data-testid="${testId}"]`), what).toEqual([]);
}

async function openFile(page: Page, long: Texts): Promise<void> {
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await page.getByRole('button', { name: long.a11y['openFile'], exact: true }).click();
  await (await chooser).setFiles({ name: 'score.pdf', mimeType: 'application/pdf', buffer: scoreBytes });
}

/** Closes the hint bubbles one by one (a pointerdown touches nothing) until none is left: a bubble lies over the tool that is pressed next. */
async function closeHints(page: Page): Promise<void> {
  while ((await bubble(page).count()) > 0) {
    await page.evaluate(() => globalThis.document.dispatchEvent(new PointerEvent('pointerdown')));
    await page.waitForTimeout(NEGATIVE_SETTLE_MS);
  }
}

for (const [language, locale] of LANGUAGES) {
  test.describe(`language ${language}`, () => {
    test.use({ locale });

    test(`I18-006 HNT-008 long ${language} hint bubbles are not cut off and stay inside the window`, { tag: '@smoke' }, async ({ page }) => {
      const long = await start(page, language);
      await expectFits(page, 'hint-bubble', 'openFile');
      await openFile(page, long);
      const last = HINT_IDS[HINT_IDS.length - 1]!;
      const seen: string[] = [];
      let finished = false;
      while (!finished) {
        await expect(bubble(page)).toBeVisible({ timeout: DETECTION_TIMEOUT_MS });
        const text = (await bubble(page).textContent())!;
        const id = HINT_IDS.find((hint) => text.includes(long.hints[hint]!));
        expect(id, `a hint of the language file: ${text}`).toBeDefined();
        seen.push(id!);
        await expectFits(page, 'hint-bubble', id!);
        finished = id === last;
        await page.evaluate(() => globalThis.document.dispatchEvent(new PointerEvent('pointerdown'))); // closes it, touching nothing
        await expect(bubble(page).filter({ hasText: long.hints[id!]! })).toHaveCount(0);
      }
      // the progress hint shows only while detection runs; the layout decides which of the tool hints come
      expect(seen).toContain(last);
    });

    test(`I18-006 long ${language} texts in the detection parameter popup are not cut off`, async ({ page }, testInfo) => {
      test.skip(!DESKTOP_PROJECTS.includes(testInfo.project.name), 'a long press with the mouse: desktop projects');
      await page.setViewportSize({ width: TUNABLES.layout.minSupportedWidthPx, height: 568 });
      const long = await start(page, language);
      await page.evaluate(() => globalThis.document.dispatchEvent(new PointerEvent('pointerdown'))); // closes the first hint
      await openFile(page, long);
      await openTools(page, (key) => long.a11y[key]!); // compact at this width: the sheet holds the tool; its button has the long text
      const tool = await detectionTool(page);
      await expect(tool).toBeEnabled({ timeout: DETECTION_TIMEOUT_MS });
      await closeHints(page);
      await holdMouseUntil(tool, () => expect(page.getByTestId('detection-params')).toBeVisible());
      await expectFits(page, 'detection-params', 'detection-params', true);
    });
  });
}
