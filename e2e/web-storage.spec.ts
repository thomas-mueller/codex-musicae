import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { desktopTest } from './support/desktop';
import { holdMouseUntil } from './support/long-press';
import { pressRatio } from './support/document-area';
import { enterFullScreen } from './support/modes';
import { drag, enterOrganization, strokeLine, tool, waitForDrawnPage } from './support/saving';
import { label, openScoreInOrganization } from './support/score';

// V2-M3 S3, default base URL = the production web build (EDN-014): whatever the user does, the browser keeps nothing.
const SWATCH = 3;

/** Opens the popup of a tool by a long press on its button. */
async function openToolPopup(page: Page, button: Locator): Promise<void> {
  await holdMouseUntil(button, () => expect(page.locator('app-tool-popup')).toBeVisible());
}

/** EDN-014, DEC-241: the only keys of the web build, those of the first-run hints. */
const HINT_KEYS = [`${TUNABLES.persistence.keyPrefix}${TUNABLES.persistence.hintsKey}`, `${TUNABLES.persistence.keyPrefix}setting.showHints`];

/** Nothing but the hint keys is stored. */
async function expectOnlyHints(context: BrowserContext, page: Page): Promise<void> {
  const { local, ...rest } = await storedState(context, page);
  expect(rest).toEqual({ cookies: [], session: 0, databases: [] });
  expect(local.filter((key) => !HINT_KEYS.includes(key))).toEqual([]);
}

/** What the browser keeps for this origin: cookies, both Web Storage areas and the IndexedDB databases. */
async function storedState(context: BrowserContext, page: Page) {
  const inPage = await page.evaluate(async () => ({
    local: Object.keys(globalThis.localStorage),
    session: globalThis.sessionStorage.length,
    databases: (await globalThis.indexedDB.databases()).map((db) => db.name),
  }));
  return { cookies: await context.cookies(), ...inPage };
}

desktopTest('EDN-014 EDN-016 the web build stores no cookie, sessionStorage or IndexedDB data and no localStorage but the keys of the hints, and starts empty', async ({ page }) => {
  const context = page.context();
  await openScoreInOrganization(page);
  await waitForDrawnPage(page);

  // change a setting: pen color and width
  await tool(page, 'pen').click();
  await openToolPopup(page, tool(page, 'pen'));
  await page.locator('app-tool-popup .swatch button').nth(SWATCH).click();
  await page.locator('app-tool-popup .thicker').click();
  const area = (await page.locator('app-canvas-area .content').boundingBox())!;
  await page.mouse.click(area.x + 3, area.y + area.height / 2);
  await expect(page.locator('app-tool-popup')).toHaveCount(0);

  // draw, switch modes, zoom, change the slide ratio
  const line = await strokeLine(page);
  await drag(page, line.from, line.to);
  await enterFullScreen(page);
  await enterOrganization(page);
  await page.getByRole('button', { name: label('zoomIn'), exact: true }).click();
  await pressRatio(page, 'showMore');
  await page.waitForTimeout(TUNABLES.persistence.sessionDebounceMs * 3); // longer than any debounced write would take

  await expectOnlyHints(context, page);

  // the next start is empty: no restored tab, still nothing stored
  await page.reload();
  await expect(page.locator('app-file-item')).toHaveCount(0);
  await expectOnlyHints(context, page);
});

desktopTest('EDN-015 the service worker still serves the app from its own cache without storing user data', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'EDN-015 offline service-worker coverage is Chromium-only (as PLT-009)');
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(() => globalThis.navigator.serviceWorker.ready);
  await page.reload({ waitUntil: 'networkidle' });
  await expect.poll(() => page.evaluate(() => globalThis.navigator.serviceWorker.controller !== null)).toBe(true);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(TUNABLES.identity.appName);
  await context.setOffline(false);
  await expectOnlyHints(context, page);
});
