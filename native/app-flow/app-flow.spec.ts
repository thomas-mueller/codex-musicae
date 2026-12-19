import { inkLayer } from '../../e2e/support/annotations';
import { inkedPixelsNear } from '../../e2e/support/pixels';
import { COLOR_TOLERANCE, inspect, qpdfCheck, RED, strokeLine, waitForDrawnPage } from '../../e2e/support/saving';
import { SCORE_NAME, scoreBytes, waitForFinalSlideCount } from '../../e2e/support/score';
import { selectPen, touchStroke } from '../../e2e/support/touch-stroke';
import { TUNABLES } from '../../src/config/tunables';
import { expect, test } from '../support/device';

// Native part 1, the app flow (TST-019, PLT-017): the paid debug APK on an Android tablet. The PDF arrives as "Open with" (FIL-018), is detected, gets one
// pen stroke by finger (ANN-062), is saved in place by the autosave (SAV-008, EDN-001) and is there again after the app was stopped and started.
// UNVERIFIED(device) until the first emulator run (docs/android-ci.md); the in-place save needs the `content:` grant of `viewPdfCommand`.
const AUTOSAVE_WAIT_MS = TUNABLES.saving.autosaveIdleMs * 10;

test('TST-019 PLT-017 FIL-018 SAV-008 open with, detect, draw, save in place and reopen on an Android tablet', async ({ app }) => {
  await app.open(SCORE_NAME, scoreBytes);
  expect(await waitForFinalSlideCount(app.page)).toBeGreaterThan(1);
  await waitForDrawnPage(app.page);

  await selectPen(app.page);
  const line = await strokeLine(app.page);
  await touchStroke(app.page, line.from, line.to);
  await expect.poll(() => inkedPixelsNear(inkLayer(app.page), RED, COLOR_TOLERANCE)).toBeGreaterThan(0);

  // the autosave writes into the file the app was given: read it from the device
  await expect
    .poll(async () => (await inspect(await app.read(SCORE_NAME))).ink?.length ?? 0, { timeout: AUTOSAVE_WAIT_MS })
    .toBe(1);
  qpdfCheck(await app.read(SCORE_NAME));

  await app.restart();
  await waitForFinalSlideCount(app.page);
  await waitForDrawnPage(app.page);
  await expect.poll(() => inkedPixelsNear(inkLayer(app.page), RED, COLOR_TOLERANCE)).toBeGreaterThan(0);
});
