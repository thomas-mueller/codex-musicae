import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { clickMode } from './support/modes';
import { readPixels } from './support/pixels';
import { label, openScoreInAnnotation } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

const SHOW_MORE_CLICKS = 8; // 1.6 -> 0.8: a slide far narrower than the stage
const RATIO = 0.8;
const BESIDE_PX = 4; // how far left of the slide itself the sampled column lies

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const GRAYS = [rgb(TUNABLES.colors.canvasGrey), rgb(TUNABLES.colors.slideStrip)];

/** How many pixels just left of the slide itself, inside the wider picture, are neither of the two grays. */
async function contentBesideSlide(page: Page): Promise<number> {
  const stage = (await page.locator('app-slide-view').boundingBox())!;
  const left = stage.x + (stage.width - stage.height * RATIO) / 2 - BESIDE_PX;
  const { data } = await readPixels(page, { x: Math.floor(left), y: Math.ceil(stage.y), width: 1, height: Math.floor(stage.height) - TUNABLES.layout.progressLineHeightPx });
  let content = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!GRAYS.some((gray) => gray.every((value, channel) => Math.abs(data[i + channel]! - value) <= 2))) {
      content++;
    }
  }
  return content;
}

test('SLD-029 @smoke the page continues beside the slide, in annotation and slide mode', async ({ page }) => {
  await openScoreInAnnotation(page);
  for (let i = 0; i < SHOW_MORE_CLICKS; i++) {
    await page.locator('app-bottom-bar').getByRole('button', { name: label('showMore'), exact: true }).click();
  }
  const stage = (await page.locator('app-slide-view').boundingBox())!;
  await expect.poll(async () => (await page.getByTestId('slide').boundingBox())?.width).toBeCloseTo(stage.width, 0);
  await expect.poll(() => contentBesideSlide(page)).toBeGreaterThan(0);
  await clickMode(page, 'modePresentation');
  await expect(page.getByTestId('progress-line')).toBeAttached(); // slide mode is on; the line has no width on the first slide
  await expect.poll(() => contentBesideSlide(page)).toBeGreaterThan(0);
});
