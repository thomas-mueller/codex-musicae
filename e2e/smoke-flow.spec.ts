import { expect, test } from '@playwright/test';

import { inkLayer } from './support/annotations';
import { leavePresentationWithEscape } from './support/fullscreen';
import { inkedPixelsNear } from './support/pixels';
import { COLOR_TOLERANCE, forceFilePaths, inspect, openPdf, qpdfCheck, RED, saveCopyDownload, strokeLine, waitForDrawnPage } from './support/saving';
import { expectSlide, pastDeadTime, scoreBytes, waitForFinalSlideCount } from './support/score';
import { PAID_URL } from './support/editions';
import { selectPen, touchStroke } from './support/touch-stroke';
import { enterFullScreen } from './support/modes';
// V2-M3 S2: these specs need saving, restoring or persisted settings, which the free build switches off.
test.use({ baseURL: PAID_URL });

// The smoke subset of the cross-browser matrix (PLT-011): open a PDF, navigate, draw, save a copy. It is the only
// drawing and saving flow the phone and tablet profiles run; the desktop engines run the whole suite.
test('PLT-011 TST-003 TST-004 open a PDF, navigate, draw and save a copy', { tag: '@smoke' }, async ({ page }) => {
  await forceFilePaths(page);
  await page.goto('/');
  await openPdf(page, scoreBytes, 'score.pdf');
  const slides = await waitForFinalSlideCount(page);
  expect(slides).toBeGreaterThan(1);
  await waitForDrawnPage(page);

  await selectPen(page);
  const line = await strokeLine(page);
  await touchStroke(page, line.from, line.to);
  await expect.poll(() => inkedPixelsNear(inkLayer(page), RED, COLOR_TOLERANCE)).toBeGreaterThan(0);

  await enterFullScreen(page);
  for (const [key, slide] of [['ArrowRight', 2], ['ArrowLeft', 1]] as const) {
    await pastDeadTime(page);
    await page.keyboard.press(key);
    await expectSlide(page, slide);
  }
  await leavePresentationWithEscape(page);

  const copy = await saveCopyDownload(page);
  qpdfCheck(copy.bytes);
  const saved = await inspect(copy.bytes);
  expect(saved.ink).toHaveLength(1);
  expect(saved.metadata?.kind).toBe('ok');
});
