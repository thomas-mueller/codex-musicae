import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { cutTexts, serveLongTexts } from './support/fit';
import { clickMode, type ModeKey, type PageKey, togglePage, toggleSettings } from './support/modes';

type Texts = { a11y: Record<string, string>; settings: { reset: { button: string; question: string } } };

// the language file is replaced by a route, which a service worker would bypass
test.use({ serviceWorkers: 'block', locale: 'de-DE' });

async function start(page: Page) {
  const long = (await serveLongTexts(page, 'de')) as unknown as Texts;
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

async function checkEveryScreen(page: Page): Promise<void> {
  const { long } = await start(page);
  for (const mode of ['modeAnnotation', 'modeOrganization', 'help', 'settings']) {
    await (['settings', 'help'].includes(mode) ? togglePage(page, mode as PageKey, (key) => long.a11y[key]!) : clickMode(page, mode as ModeKey, (key) => long.a11y[key]!));
    if (mode === 'help') {
      await page.addStyleTag({ content: 'app-help-view * { transition: none !important; animation: none !important }' });
      for (const header of await page.locator('app-help-view mat-expansion-panel-header').all()) {
        await header.click(); // the text of a closed panel is hidden on purpose: open them all
      }
      await expect(page.locator('app-help-view mat-expansion-panel.mat-expanded')).toHaveCount(await page.locator('app-help-view mat-expansion-panel').count());
      expect(await cutTexts(page, 'app-help-view'), mode).toEqual([]);
    }
    await expect(page.getByTestId('mode-menu')).toHaveCount(0); // UIX-040: the narrow mode choice lies in the top bar
    await expectInsideWindow(page, '[data-area="top"] button');
    expect(await cutTexts(page, '[data-area="top"]'), `top bar in ${mode}`).toEqual([]);
  }
  await expect(page.locator('app-settings-view')).toContainText(long.settings.reset.question.split('?')[0]!);
  expect(await cutTexts(page, 'app-settings-view'), 'settings').toEqual([]);
  await page.getByRole('button', { name: long.settings.reset.button, exact: true }).click();
  await expect(page.getByTestId('reset-dialog')).toContainText(long.settings.reset.question);
  expect(await cutTexts(page, '[data-testid="reset-dialog"]'), 'reset dialog').toEqual([]);
  await expectInsideWindow(page, '[data-testid="reset-dialog"], [data-testid="reset-dialog"] button');
}

// on every project with its own viewport: phones and tablets run it as smoke tests
test('I18-006 long German texts are not cut off in the top bar, the settings and the reset dialog', { tag: '@smoke' }, async ({ page }) => {
  await checkEveryScreen(page);
});

test.describe('at the minimum supported width', () => {
  test.use({ viewport: { width: TUNABLES.layout.minSupportedWidthPx, height: 568 } });

  test('I18-006 UIX-016 long German texts are not cut off at the minimum width', async ({ page }) => {
    await checkEveryScreen(page);
  });

  test('I18-006 control: the fit check reports clipped text and a select that is too narrow', async ({ page }) => {
    const { long } = await start(page);
    await toggleSettings(page, (key) => long.a11y[key]!);
    expect(await cutTexts(page, 'app-settings-view')).toEqual([]);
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
