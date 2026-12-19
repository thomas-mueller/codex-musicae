import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { cutTexts, serveLongTexts } from './support/fit';
import { type PageKey, toggleArea, toggleSettings } from './support/modes';

type Texts = { a11y: Record<string, string>; settings: { reset: { button: string; question: string } } };

/** Every language with the system locale that selects it (I18-004). */
const LANGUAGES = [
  ['en', 'en-US'],
  ['de', 'de-DE'],
  ['es', 'es-ES'],
  ['fr', 'fr-FR'],
  ['it', 'it-IT'],
  ['pt-BR', 'pt-BR'],
  ['nl', 'nl-NL'],
] as const;

// the language file is replaced by a route, which a service worker would bypass
test.use({ serviceWorkers: 'block' });

async function start(page: Page, language: string) {
  const long = (await serveLongTexts(page, language)) as unknown as Texts;
  await page.goto('/');
  const button = (key: string) => page.getByRole('button', { name: long.a11y[key], exact: true });
  await expect(button('mainMenu')).toBeVisible(); // the long texts are in use
  return { long, button };
}

async function expectInsideWindow(page: Page, selector: string): Promise<void> {
  for (const element of await page.locator(selector).all()) {
    await expect(element).toBeInViewport({ ratio: 1 });
  }
}

async function checkEveryScreen(page: Page, language: string): Promise<void> {
  const { long } = await start(page, language);
  for (const screen of ['pages', 'document', 'help', 'info', 'settings']) {
    if (screen !== 'pages') {
      await toggleArea(page, screen as PageKey, (key) => long.a11y[key]!);
    }
    if (screen !== 'pages' && screen !== 'settings') {
      // the sidenav may still be sliding in
      await expect.poll(() => cutTexts(page, `app-${screen}-view`), { message: screen }).toEqual([]);
    }
    await expectInsideWindow(page, '[data-area="top"] button');
    expect(await cutTexts(page, '[data-area="top"]'), `top bar with ${screen}`).toEqual([]);
  }
  await expect(page.locator('app-settings-view')).toContainText(long.settings.reset.question.split('?')[0]!);
  // the sidenav may still be sliding in
  await expect.poll(() => cutTexts(page, 'app-settings-view'), { message: 'settings' }).toEqual([]);
  await page.getByRole('button', { name: long.settings.reset.button, exact: true }).click();
  await expect(page.getByTestId('reset-dialog')).toContainText(long.settings.reset.question);
  expect(await cutTexts(page, '[data-testid="reset-dialog"]'), 'reset dialog').toEqual([]);
  await expectInsideWindow(page, '[data-testid="reset-dialog"], [data-testid="reset-dialog"] button');
}

// on every project with its own viewport: phones and tablets run it as smoke tests
for (const [language, locale] of LANGUAGES) {
  test.describe(`language ${language}`, () => {
    test.use({ locale });

    test(`I18-006 long ${language} texts are not cut off in the top bar, the sidenav areas and the reset dialog`, { tag: '@smoke' }, async ({ page }) => {
      await checkEveryScreen(page, language);
    });

    test.describe('at the minimum supported width', () => {
      test.use({ viewport: { width: TUNABLES.layout.minSupportedWidthPx, height: 568 } });

      test(`I18-006 UIX-016 long ${language} texts are not cut off at the minimum width`, async ({ page }) => {
        await checkEveryScreen(page, language);
      });
    });
  });
}

test.describe('the fit check itself', () => {
  test.use({ locale: 'de-DE', viewport: { width: TUNABLES.layout.minSupportedWidthPx, height: 568 } });

  test('I18-006 control: the fit check reports clipped text and a select that is too narrow', async ({ page }) => {
    const { long } = await start(page, 'de');
    await toggleSettings(page, (key) => long.a11y[key]!);
    await expect.poll(() => cutTexts(page, 'app-settings-view')).toEqual([]); // the sidenav may still be sliding in
    await page.addStyleTag({
      content: 'app-settings-view h2 { width: 20px !important; overflow: hidden; white-space: nowrap } app-settings-view mat-form-field { width: 60px !important; max-width: 60px } app-settings-view .mat-mdc-select-value-text { white-space: nowrap !important; overflow: visible !important }',
    });
    const cut = await cutTexts(page, 'app-settings-view');
    const selects = await page.locator('app-settings-view mat-select').count();
    expect(selects).toBeGreaterThan(0);
    expect(cut.filter((text) => text.startsWith('select: '))).toHaveLength(selects);
    expect(cut.length).toBeGreaterThan(1);
  });
});
