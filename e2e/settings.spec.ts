import { expect, test, type Locator, type Page } from '@playwright/test';
import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { PAID_URL } from './support/editions';
import { readTranslations } from './support/fit';
import { holdMouseUntil } from './support/long-press';
import { clickMode, toggleSettings, type ModeKey } from './support/modes';
import { label, openScore, openScoreInAnnotation, waitForFinalSlideCount } from './support/score';
import { sheet } from './support/overlays';

const shell = (page: Page): Locator => page.locator('app-shell');
const button = (page: Page, key: string): Locator => page.getByRole('button', { name: label(key), exact: true });
const resetButton = (page: Page): Locator => page.getByRole('button', { name: en.settings.reset.button, exact: true });
const GROUPS = ['general', 'display', 'slideMode', 'files'];
/** Far below the seconds a request took while a first visit's service worker was installing. */
const SWITCH_TIMEOUT_MS = 2_000;
const PICKED_COLOR = 3;
const DEFAULT_COLOR = (TUNABLES.colors.penPresets as readonly string[]).indexOf(TUNABLES.annotation.defaultPen.color);

const swatch = (page: Page, index: number): Locator => page.locator('app-tool-popup .swatch button').nth(index);

/** The V1 pen popup, by long press on the pen button of the tool strip (desktop layout). */
async function openPenPopup(page: Page): Promise<void> {
  await holdMouseUntil(button(page, 'pen'), () => expect(page.locator('app-tool-popup')).toBeVisible());
}

async function expectPenColor(page: Page, index: number): Promise<void> {
  await openPenPopup(page);
  await expect(swatch(page, index)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('app-tool-popup')).toHaveCount(0);
}

async function choosePenColor(page: Page, index: number): Promise<void> {
  await openPenPopup(page);
  await swatch(page, index).click();
  await expect(swatch(page, index)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
}

/** Settings button, "Reset all settings", then the dialog's answer, and back to the score. */
async function resetAllSettings(page: Page, answer: 'cancel' | 'confirm'): Promise<void> {
  await button(page, 'settings').click();
  await resetButton(page).click();
  await page.getByTestId(`reset-${answer}`).click();
  await expect(page.getByTestId('reset-dialog')).toHaveCount(0);
  await button(page, 'settings').click();
  await expect(shell(page)).toHaveAttribute('data-mode', 'annotation');
}

desktopTest('UIX-023 free web: reset asks first and puts the pen color back for the session', async ({ page }) => {
  await openScoreInAnnotation(page);
  await choosePenColor(page, PICKED_COLOR);
  await resetAllSettings(page, 'cancel');
  await expectPenColor(page, PICKED_COLOR);
  await resetAllSettings(page, 'confirm');
  await expectPenColor(page, DEFAULT_COLOR);
});

test.describe('paid build', () => {
  test.use({ baseURL: PAID_URL });

  desktopTest('UIX-023 EDN-008 paid: a confirmed reset is still in effect after a reload', async ({ page }) => {
    await openScoreInAnnotation(page);
    await choosePenColor(page, PICKED_COLOR);
    await page.reload();
    await openScore(page);
    await waitForFinalSlideCount(page);
    await expectPenColor(page, PICKED_COLOR); // stored, so there is something to reset
    await resetAllSettings(page, 'confirm');
    await expectPenColor(page, DEFAULT_COLOR);
    await page.reload();
    await openScore(page);
    await waitForFinalSlideCount(page);
    await expectPenColor(page, DEFAULT_COLOR);
  });
});

test.describe('reset dialog at the minimum supported width', () => {
  test.use({ viewport: { width: TUNABLES.layout.minSupportedWidthPx, height: 568 } });

  test('UIX-016 UIX-023 the reset dialog fits the screen and cancel closes it', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/');
    await toggleSettings(page); // UIX-052: in the menu of the narrow top bar
    await expect(resetButton(page)).toBeInViewport({ ratio: 1 });
    await resetButton(page).click();
    for (const id of ['reset-dialog', 'reset-cancel', 'reset-confirm']) {
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    }
    expect(await page.getByTestId('reset-dialog').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await page.getByTestId('reset-cancel').click();
    await expect(page.getByTestId('reset-dialog')).toHaveCount(0);
    await expect(shell(page)).toHaveAttribute('data-mode', 'settings');
  });
});

test('UIX-025 UIX-026 UIX-035 the settings button opens the four groups with the version and returns to the previous mode', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  await clickMode(page, 'modeOrganization');
  await button(page, 'settings').click();
  await expect(shell(page)).toHaveAttribute('data-mode', 'settings');
  await expect(page.locator('app-settings-view section h2')).toHaveCount(GROUPS.length);
  expect(await page.locator('app-settings-view section').evaluateAll((els) => els.map((e) => e.getAttribute('data-group')))).toEqual(GROUPS);
  await expect(page.locator('app-settings-view').getByLabel(label('versionInfo'), { exact: true })).toHaveText(/^v\d+\.\d+\.\d+$/);
  await expect(page.locator('app-tool-area')).toHaveCount(0);
  await expect(page.locator('[data-area="bottom"]')).toBeHidden();
  await button(page, 'settings').click();
  await expect(shell(page)).toHaveAttribute('data-mode', 'organization');
  await expect(page.locator('[data-area="bottom"]')).toBeVisible();
});

desktopTest('UIX-025 NAV-018 PageDown changes no slide in the settings and Escape returns to the score', async ({ page }) => {
  await openScoreInAnnotation(page);
  const indicator = page.locator('[data-area="bottom"] .indicator');
  await expect(indicator).toHaveText(/^1\D/);
  const before = await indicator.textContent();
  await button(page, 'settings').click();
  await page.keyboard.press('PageDown');
  await page.keyboard.press('Escape');
  await expect(shell(page)).toHaveAttribute('data-mode', 'annotation');
  await expect(page.locator('app-slide-view')).toBeVisible();
  await expect(indicator).toHaveText(before ?? '');
});

test.describe('at the minimum supported width', () => {
  test.use({ viewport: { width: TUNABLES.layout.minSupportedWidthPx, height: 568 } });

  test('UIX-016 UIX-025 every top-bar button is fully visible and touch-sized in every mode', async ({ page }) => {
    await page.goto('/');
    for (const mode of ['modeAnnotation', 'modeOrganization', 'settings']) {
      await (mode === 'settings' ? toggleSettings(page) : clickMode(page, mode as ModeKey));
      const boxes = await page.locator('[data-area="top"] button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
      expect(boxes.length, mode).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(box.left, mode).toBeGreaterThanOrEqual(0);
        expect(box.right, mode).toBeLessThanOrEqual(TUNABLES.layout.minSupportedWidthPx);
        expect(box.width, mode).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
      }
    }
  });
});

test.describe('compact landscape', () => {
  test.use({ viewport: { width: 800, height: 360 } });

  test('UIX-033 UIX-056 the sheet of the tools holds every tool, undo and redo, all on screen', async ({ page }) => {
    await openScoreInAnnotation(page);
    await button(page, 'toolFab').click();
    for (const key of ['highlighter', 'pen', 'stamp', 'text', 'mover', 'eraser', 'undo', 'redo']) {
      await expect(sheet(page).getByRole('button', { name: label(key), exact: true })).toBeInViewport({ ratio: 1 });
    }
  });
});

const translations = (language: string) => readTranslations(language) as unknown as {
  a11y: Record<string, string>;
  settings: { groups: Record<string, string>; reset: { button: string } };
};
const en = translations('en');
const de = translations('de');
const headings = (page: Page) => page.locator('app-settings-view h2');
const languageSelect = (page: Page) => page.locator('[data-setting="language"] select');
const german = (page: Page, key: string) => page.getByRole('button', { name: de.a11y[key], exact: true });

async function expectLanguage(page: Page, texts: typeof en, language: string): Promise<void> {
  await expect(headings(page)).toHaveText(Object.values(texts.settings.groups));
  await expect(page.locator('html')).toHaveAttribute('lang', language);
}

test.describe('system language', () => {
  test.use({ locale: 'de-AT' });

  test('I18-004 a de-AT system starts in de', async ({ page }) => {
    await page.goto('/');
    await german(page, 'settings').click();
    await expectLanguage(page, de, 'de');
    await expect(languageSelect(page)).toHaveValue('system');
  });
});

test('I18-004 EDN-005 free web: a chosen language applies at once and is gone after a reload', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  await button(page, 'settings').click();
  await expectLanguage(page, en, 'en');
  await languageSelect(page).selectOption('de');
  await expectLanguage(page, de, 'de');
  await expect(german(page, 'openFile')).toBeVisible();
  await page.reload();
  await button(page, 'settings').click();
  await expectLanguage(page, en, 'en');
});

// the service worker is on and nothing waits for it: on a first visit it is still installing
test('I18-004 on a first visit a chosen language applies at once, without a request', { tag: '@smoke' }, async ({ page, context }) => {
  await page.goto('/');
  await button(page, 'settings').click();
  await expectLanguage(page, en, 'en');
  const requests: string[] = [];
  // requests of the page only: Chromium also reports the service worker filling its cache
  context.on('request', (request) => {
    if (request.url().includes('/assets/i18n/') && request.serviceWorker() === null) {
      requests.push(request.url());
    }
  });
  await languageSelect(page).selectOption('de');
  await expect(headings(page).first()).toHaveText(de.settings.groups['general']!, { timeout: SWITCH_TIMEOUT_MS });
  expect(requests).toEqual([]);
});

test.describe('paid build, language', () => {
  test.use({ baseURL: PAID_URL });

  test('I18-004 UIX-023 EDN-008 paid: German survives a reload until "Reset all settings"', async ({ page }) => {
    await page.goto('/');
    await button(page, 'settings').click();
    await languageSelect(page).selectOption('de');
    await expectLanguage(page, de, 'de');
    await page.reload();
    await german(page, 'settings').click();
    await expectLanguage(page, de, 'de');
    await expect(languageSelect(page)).toHaveValue('de');
    await page.getByRole('button', { name: de.settings.reset.button, exact: true }).click();
    await page.getByTestId('reset-confirm').click();
    await expectLanguage(page, en, 'en');
    await expect(languageSelect(page)).toHaveValue('system');
    await page.reload();
    await button(page, 'settings').click();
    await expectLanguage(page, en, 'en');
  });
});

