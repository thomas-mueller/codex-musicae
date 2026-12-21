// The picture of the flyer (V2-M19 S5, STO-013): the pro app in organization mode, page 34 of a score at the top of the view (and the same place in full screen mode), with a sheet break on the last system of the page before and one after the sixth system of the page.
// Run: npm run build:flyer-screenshot -- <score.pdf> (needs `npm run build:native-pro -- --output-path dist/native-pro`).
// The score is Handel, Messiah, violin I, Kalmus (IMSLP450642, public domain); it is not part of the repository. Writes docs/store/flyer-organization.png and flyer-full-screen.png.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { chromium } from '@playwright/test';
import { TUNABLES } from '../src/config/tunables.ts';

const PAGE_NUMBER = 34; // counted from 1
const PORT = 4179;
const VIEWPORT = { width: 1000, height: 640 };
const SCALE = 2;
const DETECTION_TIMEOUT_MS = 20 * 60 * 1000;
const BREAK_LEAD_PX = 24; // the break lies at the end of page 33: the view starts this far above it, so that it shows
const SYSTEMS_BEFORE_BREAK = 6; // a second sheet break on page 34 after this many systems, for the picture
const SETTLE_MS = 3000; // the tiles of the page are drawn after the scroll
const OUTPUT = 'docs/store/flyer-organization.png';
const OUTPUT_FULL_SCREEN = 'docs/store/flyer-full-screen.png';
const score = process.argv[2];
if (!score) {
  console.error('usage: npm run build:flyer-screenshot -- <score.pdf>');
  process.exit(1);
}
const { openFile: openLabel, fullScreen: fullScreenLabel, dismissNotice: dismissLabel } = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')).a11y;

const server = spawn(process.execPath, ['scripts/serve-static.mjs', 'dist/native-pro/browser', String(PORT)], { stdio: 'ignore' });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: SCALE, locale: 'en-US' });
  const page = await context.newPage();
  await page.addInitScript((hintsSetting) => {
    delete globalThis.showOpenFilePicker; // the file input, as in the tests
    globalThis.localStorage.setItem(hintsSetting, 'false'); // no hint bubbles in the picture
  }, `${TUNABLES.persistence.keyPrefix}setting.showHints`);
  for (let tries = 0; ; tries++) {
    try {
      await page.goto(`http://127.0.0.1:${PORT}/`);
      break;
    } catch (error) {
      if (tries > 20) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: openLabel, exact: true }).click();
  await (await chooser).setFiles({ name: basename(score), mimeType: 'application/pdf', buffer: readFileSync(score) });

  const viewer = page.getByTestId('org-viewer');
  await viewer.waitFor({ timeout: DETECTION_TIMEOUT_MS });
  // Detection is complete when the number of music sheets is known (the same sign the E2E tests use).
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="org-viewer"]')?.getAttribute('data-slides') ?? 0) > 0, undefined, { timeout: DETECTION_TIMEOUT_MS });
  const target = page.getByTestId(`org-page-${PAGE_NUMBER - 1}`);
  if ((await target.count()) === 0) throw new Error(`the score has no page ${PAGE_NUMBER}`);
  const scrollToPage = () =>
    viewer.evaluate((scroller, number) => {
      const top = scroller.querySelector(`[data-testid="org-page-${number - 1}"]`).getBoundingClientRect().top;
      scroller.scrollTop += top - scroller.getBoundingClientRect().top;
    }, PAGE_NUMBER);
  await scrollToPage();
  // A sheet break at the last system of the page before: the sheet break tool, then the right end of that system, then the tool is released.
  await page.getByTestId('tool-break').click();
  const lastSystemBefore = await page.evaluate((number) => {
    const limit = document.querySelector(`[data-testid="org-page-${number - 1}"]`).getBoundingClientRect().top;
    const zones = [...document.querySelectorAll('[data-testid="mark-zone"][data-end="right"]')].filter((zone) => zone.getBoundingClientRect().top < limit);
    return Math.max(0, ...zones.map((zone) => Number(zone.getAttribute('data-print'))));
  }, PAGE_NUMBER);
  if (!lastSystemBefore) throw new Error(`no system before page ${PAGE_NUMBER}`);
  await page.locator(`[data-testid="mark-zone"][data-print="${lastSystemBefore}"][data-end="right"]`).click();
  // and a second one after the sixth system of the page, to show how sheets are cut
  const sixthSystem = await page.evaluate(({ number, count }) => {
    const top = document.querySelector(`[data-testid="org-page-${number - 1}"]`).getBoundingClientRect().top;
    const zones = [...document.querySelectorAll('[data-testid="mark-zone"][data-end="right"]')].filter((zone) => zone.getBoundingClientRect().top >= top);
    return zones.map((zone) => Number(zone.getAttribute('data-print'))).sort((a, b) => a - b)[count - 1];
  }, { number: PAGE_NUMBER, count: SYSTEMS_BEFORE_BREAK });
  if (!sixthSystem) throw new Error(`page ${PAGE_NUMBER} has fewer than ${SYSTEMS_BEFORE_BREAK} systems`);
  await page.locator(`[data-testid="mark-zone"][data-print="${sixthSystem}"][data-end="right"]`).click();
  await page.getByTestId('tool-break').click();
  const notice = page.getByRole('button', { name: dismissLabel, exact: true });
  await notice.first().click(); // the notice that the file cannot be saved is not part of the picture
  await notice.first().waitFor({ state: 'hidden' });
  await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2);
  await page.evaluate(() => document.activeElement?.blur()); // no tooltip of a focused button in the picture
  await scrollToPage();
  await viewer.evaluate((scroller, lead) => {
    const line = scroller.querySelector('[data-testid="org-bar-break-line"]');
    if (line) scroller.scrollTop += line.getBoundingClientRect().top - scroller.getBoundingClientRect().top - lead;
  }, BREAK_LEAD_PX);
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: OUTPUT, type: 'png' });
  console.log(`Wrote ${OUTPUT}`);
  // The second picture: full screen mode, which starts at the system of the view.
  await page.getByRole('button', { name: fullScreenLabel, exact: true }).click();
  await page.locator('app-shell[data-mode="presentation"]').waitFor();
  await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2);
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: OUTPUT_FULL_SCREEN, type: 'png' });
  console.log(`Wrote ${OUTPUT_FULL_SCREEN}`);
} finally {
  await browser.close();
  server.kill();
}
