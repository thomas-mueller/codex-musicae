import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { TUNABLES } from '../src/config/tunables';
import { clickMode, toggleSettings } from './support/modes';

const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { a11y: Record<string, string> };
const label = (key: string) => en.a11y[key] as string;

/** aria-labels of all visible controls, in DOM order (the sprite-based buttons, indicators and sliders). */
async function labels(page: Page, area: 'top' | 'bottom' | 'tools'): Promise<string[]> {
  const root = area === 'tools' ? 'app-tool-area' : `[data-area="${area}"]`;
  return page.locator(`${root} [aria-label]`).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
}

const sizes = {
  compact: { width: 360, height: 800 },
  expanded: { width: 1280, height: 800 },
} as const;

for (const [sizeClass, viewport] of Object.entries(sizes) as [keyof typeof sizes, { width: number; height: number }][]) {
  test.describe(`${sizeClass} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test(`UIX-004 UIX-005 ${sizeClass} annotation controls match the table`, async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('app-shell')).toHaveAttribute('data-size-class', sizeClass);
      const modes = [label('modeOrganization'), label('modeAnnotation'), label('modePresentation')];
      const slider = sizeClass === 'compact' ? [label('slideIndicator')] : [label('slideSlider'), label('slideIndicator')];
      if (sizeClass === 'compact') {
        // UIX-052: narrow, so the mode group holds the one menu button
        expect(await labels(page, 'top')).toEqual([
          label('fileBar'), label('openFile'), label('modeSwitch'), label('mainMenu'),
        ]);
        expect(await labels(page, 'bottom')).toEqual([label('previous'), ...slider, label('next'), label('aspectRatio'), label('zoomLevel')]);
        expect(await labels(page, 'tools')).toEqual([label('toolFab')]);
      } else {
        expect(await labels(page, 'top')).toEqual([
          label('fileBar'), label('openFile'), label('previousFile'), label('nextFile'), label('modeSwitch'), ...modes, label('settings'),
        ]);
        expect(await labels(page, 'bottom')).toEqual([
          label('previous'), ...slider, label('next'), label('showMore'), label('showLess'), label('ratioReset'),
          label('zoomOut'), label('zoomIn'), label('zoomLevel'), // SLD-031: the ratio group left of the zoom group
        ]);
        expect(await labels(page, 'tools')).toEqual([
          label('highlighter'), label('pen'), label('stamp'), label('text'), label('mover'), label('eraser'), label('undo'), label('redo'),
        ]);
      }
    });

    test(`UIX-006 ${sizeClass} organization controls match the table`, async ({ page }) => {
      await page.goto('/');
      await clickMode(page, 'modeOrganization');
      await expect(page.locator('app-shell')).toHaveAttribute('data-mode', 'organization');
      const top = await labels(page, 'top');
      expect(top).not.toContain(label('undo'));
      expect(top).not.toContain(label('redo'));
      const bottom = await labels(page, 'bottom');
      expect(bottom).toContain(label('pageIndicator'));
      expect(bottom).not.toContain(label('showMore'));
      expect(bottom).toContain(label('zoomLevel')); // ORG-058: fit page and fit width are in its menu
      if (sizeClass === 'compact') {
        expect(await labels(page, 'tools')).toEqual([label('orgFab')]);
      } else {
        expect(bottom).toContain(label('pageSlider'));
        expect(await labels(page, 'tools')).toEqual([
          label('detectPage'), label('detectAll'), label('refineSystem'), label('deleteSystem'), label('markList'), label('bookmark'), label('startMark'), label('stop'),
          label('jump'), label('slideBreak'), label('undo'), label('redo'), // ORG-059
        ]);
      }
    });

    test(`UIX-047 ${sizeClass} bars are ${TUNABLES.layout.barHeightPx}px high and controls are touch-sized`, async ({ page }) => {
      await page.goto('/');
      for (const area of ['top', 'bottom']) {
        const box = await page.locator(`[data-area="${area}"]`).boundingBox();
        expect(Math.abs((box?.height ?? 0) - TUNABLES.layout.barHeightPx)).toBeLessThanOrEqual(1);
      }
      const boxes = await page
        .locator('app-shell button, app-shell input')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0));
      expect(boxes.length).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(box.width).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
        expect(box.height).toBeGreaterThanOrEqual(TUNABLES.layout.minTouchTargetPx - 1);
      }
    });

    test(`FIL-007 ${sizeClass} document controls are disabled, always-on controls are enabled`, async ({ page }) => {
      await page.goto('/');
      if (sizeClass === 'compact') {
        await page.getByLabel(label('toolFab'), { exact: true }).click(); // UIX-033: undo and redo are in the tool popup
      }
      const disabledControls = () => page.locator('app-shell [aria-disabled="true"], app-shell input:disabled, .cdk-overlay-container button[aria-disabled="true"]').evaluateAll(
        (els) => els.map((e) => e.getAttribute('aria-label') ?? ''),
      );
      // evaluateAll does not wait: the popups must be drawn before their controls are read
      await expect(page.getByRole('button', { name: label('undo'), exact: true })).toBeVisible();
      const disabled = new Set(await disabledControls());
      if (sizeClass === 'compact') {
        await page.keyboard.press('Escape'); // the sheet's backdrop covers the top bar
        await page.getByRole('button', { name: label('mainMenu'), exact: true }).click(); // UIX-052: the modes are in its menu
        const entry = (key: string) => page.getByRole('menuitem', { name: label(key), exact: true });
        await expect(entry('modePresentation')).toHaveAttribute('aria-disabled', 'true');
        for (const key of ['modeOrganization', 'modeAnnotation', 'settings']) {
          await expect(entry(key)).toHaveAttribute('aria-disabled', 'false');
        }
        disabled.add(label('modePresentation'));
      }
      const fileKeys = sizeClass === 'expanded' ? ['previousFile', 'nextFile'] : []; // narrow: no previous/next
      const zoomKeys = sizeClass === 'expanded' ? ['zoomOut', 'zoomIn', 'zoomLevel'] : ['zoomLevel'];
      for (const key of ['undo', 'redo', 'previous', 'next', ...zoomKeys, 'modePresentation', ...fileKeys]) {
        expect(disabled.has(label(key)), key).toBe(true);
      }
      const more = sizeClass === 'compact' ? ['aspectRatio', 'mainMenu'] : [];
      for (const key of ['openFile', 'modeOrganization', 'modeAnnotation', ...more]) {
        expect(disabled.has(label(key)), key).toBe(false);
      }
    });

    test(`UIX-035 ${sizeClass} the settings mode shows the version; there is no info button`, async ({ page }) => {
      await page.goto('/');
      await toggleSettings(page);
      await expect(page.locator('app-settings-view').getByLabel(label('versionInfo'), { exact: true })).toHaveText(/^v\d+\.\d+\.\d+$/);
      await expect(page.getByRole('button', { name: 'Info', exact: true })).toHaveCount(0);
    });

    if (sizeClass === 'expanded') {
      test('UIX-036 the expanded layout has no button for the slide-ratio menu', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('app-shell')).toHaveAttribute('data-size-class', 'expanded');
        await expect(page.getByRole('button', { name: label('aspectRatio'), exact: true })).toHaveCount(0);
      });
    }
  });
}
