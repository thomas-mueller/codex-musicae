import { expect, test, type Locator, type Page } from '@playwright/test';

import { openDetectionParams } from './support/detection';
import { enterFullScreen } from './support/modes';
import { openScoreInOrganization } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

test.beforeEach(({ browserName }, testInfo) => {
  test.skip(testInfo.project.name !== browserName, 'mouse input: desktop projects');
});

/** The root element, with a note of what the last context menu event found. */
type Noted = Element & { menuPrevented?: boolean };

/** Right-clicks the element and tells whether the app kept the browser's menu away. */
async function keptAway(page: Page, target: Locator): Promise<boolean> {
  const root = page.locator('html');
  await root.evaluate((html: Noted) => {
    delete html.menuPrevented;
    // bubbling up from the document, so after the app's handler
    html.ownerDocument.defaultView!.addEventListener('contextmenu', (event) => (html.menuPrevented = event.defaultPrevented), { once: true });
  });
  await target.click({ button: 'right' });
  await expect.poll(() => root.evaluate((html: Noted) => html.menuPrevented)).toBeDefined();
  return root.evaluate((html: Noted) => html.menuPrevented!);
}

test('@smoke UIX-043 a right click opens no browser menu, on the pages, the bars and the slide, except in a text field', async ({ page }) => {
  await openScoreInOrganization(page);
  for (const selector of ['app-canvas-area', '[data-area=top]', '[data-area=bottom]', 'app-tool-area', '[data-testid=org-viewer]']) {
    expect(await keptAway(page, page.locator(selector).first()), selector).toBe(true);
  }
  await openDetectionParams(page);
  expect(await keptAway(page, page.getByTestId('param-dpi'))).toBe(false);
  await page.getByTestId('param-dpi').press('Escape');
  await enterFullScreen(page);
  expect(await keptAway(page, page.locator('app-presentation-view'))).toBe(true);
});
