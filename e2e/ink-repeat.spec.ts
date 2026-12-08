import { expect, test } from '@playwright/test';

import { desktopTest } from './support/desktop';
import { enterFullScreen } from './support/modes';
import { inkedPixelsNear } from './support/pixels';
import { expectSlide, openScore, pastDeadTime, waitForBars, waitForFinalSlideCount } from './support/score';
import { addJumpToStart, COLOR_TOLERANCE, drag, enterOrganization, forceFilePaths, RED, strokeLine, tool, waitForDrawnPage } from './support/saving';

test.use({ viewport: { width: 1600, height: 700 } });

const MIN_SLIDES_WITH_INK = 2;

desktopTest('ANN-012 a stroke on a repeated system appears on every slide that shows that system', async ({ page }) => {
  await forceFilePaths(page);
  await page.goto('/');
  await openScore(page);
  await enterOrganization(page);
  await waitForBars(page);
  await addJumpToStart(page); // 4 -> 0: the first page is played twice
  const total = await waitForFinalSlideCount(page);
  await waitForDrawnPage(page);

  await tool(page, 'pen').click();
  const line = await strokeLine(page);
  await drag(page, line.from, line.to);
  await enterFullScreen(page);
  const ink = page.getByTestId('ink-canvas');
  await expectSlide(page, 1);
  await expect.poll(() => inkedPixelsNear(ink, RED, COLOR_TOLERANCE)).toBeGreaterThan(0);

  // Walk through all slides: the repeated system shows the stroke again where it is played again.
  let withInk = 1;
  for (let slide = 1; slide < total; slide++) {
    await pastDeadTime(page);
    await page.keyboard.press('ArrowRight');
    await expectSlide(page, slide + 1);
    await page.waitForTimeout(300);
    if ((await inkedPixelsNear(ink, RED, COLOR_TOLERANCE)) > 0) {
      withInk++;
    }
  }
  expect(withInk).toBeGreaterThanOrEqual(MIN_SLIDES_WITH_INK);
});
