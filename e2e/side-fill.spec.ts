import { expect, test, type Page } from '@playwright/test';

import { TUNABLES } from '../src/config/tunables';
import { pressRatio } from './support/document-area';
import { enterFullScreen } from './support/modes';
import { readPixels } from './support/pixels';
import { openScoreInOrganization, waitForFinalSlideCount } from './support/score';

test.use({ viewport: { width: 1280, height: 800 } });

const SHOW_MORE_CLICKS = 8; // 1.6 -> 0.8: a slide far narrower than the stage
const RATIO = 0.8;
const BESIDE_PX = 4; // how far left of the slide itself the sampled column lies

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const GRAY = rgb(TUNABLES.colors.canvasGrey);

/** How many pixels just left of the slide itself, inside the wider picture, are not canvas gray. */
async function contentBesideSlide(page: Page): Promise<number> {
  const stage = (await page.locator('app-slide-view').boundingBox())!;
  const left = stage.x + (stage.width - stage.height * RATIO) / 2 - BESIDE_PX;
  const { data } = await readPixels(page, { x: Math.floor(left), y: Math.ceil(stage.y), width: 1, height: Math.floor(stage.height) - TUNABLES.layout.progressLineHeightPx });
  let content = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!GRAY.every((value, channel) => Math.abs(data[i + channel]! - value) <= 2)) {
      content++;
    }
  }
  return content;
}

test('SLD-029 @smoke the page continues beside the slide', async ({ page }) => {
  await openScoreInOrganization(page);
  await waitForFinalSlideCount(page);
  await pressRatio(page, 'showMore', SHOW_MORE_CLICKS);
  await enterFullScreen(page);
  // both are measured anew on each try: full screen is still being laid out
  const widthLeft = async () =>
    (await page.locator('app-slide-view').boundingBox())!.width - ((await page.getByTestId('slide').boundingBox())?.width ?? 0);
  await expect.poll(widthLeft).toBeCloseTo(0, 0);
  await expect.poll(() => contentBesideSlide(page)).toBeGreaterThan(0);
});
