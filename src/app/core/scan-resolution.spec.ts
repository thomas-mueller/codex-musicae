// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { MAX_PIXELS, PAGE, RULES, scanCases, firstLookCases, pixelCases } from './fixtures/scan-resolution.cases';
import { inPagePixels, scanRender, scanPixelsPlan, mayHaveScan } from './scan-resolution';

const POINTS_PER_INCH = 72;

describe('scanRender', () => {
  for (const c of scanCases) {
    it(`DET-036 ${c.id}: ${c.name}`, () => {
      const render = scanRender(c.scan, PAGE, c.wanted, RULES, c.maxPixels ?? MAX_PIXELS, POINTS_PER_INCH);
      if (c.dpi === null) {
        expect(render).toBeNull();
      } else {
        expect(render?.dpi).toBeCloseTo(c.dpi, 9);
      }
    });
  }

  it('DET-036 every pixel of the scan is one bitmap pixel, also with square pixels that differ a little', () => {
    const scan = { widthPx: 1200, heightPx: 1503, rect: { x: 0, y: 0, width: 576, height: 720 } };
    const render = scanRender(scan, PAGE, 150, RULES, MAX_PIXELS, POINTS_PER_INCH)!;
    expect(scan.rect.width * render.scaleX).toBeCloseTo(scan.widthPx, 9);
    expect(scan.rect.height * render.scaleY).toBeCloseTo(scan.heightPx, 9);
    expect(render.region).toEqual({ x: 0, y: 0, width: 576, height: 720 });
  });

  it('DET-036 a scan that does not start on a whole bitmap pixel is moved onto one by beginning the page a little earlier', () => {
    const scan = { widthPx: 900, heightPx: 1200, rect: { x: 10.1, y: 20.3, width: 432, height: 576 } };
    const { region, scaleX, scaleY } = scanRender(scan, PAGE, 150, RULES, MAX_PIXELS, POINTS_PER_INCH)!;
    for (const [start, regionStart, scale] of [[scan.rect.x, region.x, scaleX], [scan.rect.y, region.y, scaleY]] as const) {
      const pixel = (start - regionStart) * scale;
      expect(pixel).toBeCloseTo(Math.round(pixel), 6);
      expect(regionStart).toBeLessThanOrEqual(0);
      expect(regionStart * scale).toBeGreaterThan(-1);
    }
    expect(region.x + region.width).toBeCloseTo(PAGE.width, 9);
    expect(region.y + region.height).toBeCloseTo(PAGE.height, 9);
  });
});

describe('mayHaveScan', () => {
  for (const { id, name, widths, wanted, look } of firstLookCases) {
    it(`DET-036 DET-037 ${id} ${name}`, () => {
      expect(mayHaveScan(widths, PAGE, wanted, RULES, POINTS_PER_INCH)).toBe(look);
    });
  }
});

describe('scanPixelsPlan', () => {
  const plan = (scan: (typeof pixelCases)[number]['scan']) =>
    scanPixelsPlan(scan, PAGE, 150, 150 / POINTS_PER_INCH, RULES, MAX_PIXELS, POINTS_PER_INCH);

  for (const c of pixelCases) {
    it(`DET-037 ${c.id}: ${c.name}`, () => {
      const found = plan(c.scan);
      expect(found === null ? null : found.target ? 'reduced' : 'own').toBe(c.mode);
    });
  }

  it('DET-037 a finer scan is reduced to the size its place has at the resolution in use, and the boxes are measured in it', () => {
    const rect = { x: 36, y: 72, width: 504, height: 576 };
    const found = plan({ widthPx: 2800, heightPx: 3200, rect })!;
    expect(found.target).toEqual({ width: 1050, height: 1200 });
    expect(found.dpi).toBeCloseTo(150, 9);
    const set = inPagePixels([{ area: 1, rect: { x: 0, y: 0, width: 10, height: 10 } }], found, PAGE);
    expect(set.width).toBeCloseTo(1200, 9);
    expect(set.components[0]!.rect.x).toBeCloseTo(75, 9);
    expect(set.components[0]!.rect.y).toBeCloseTo(150, 9);
  });
});

describe('inPagePixels', () => {
  it('DET-036 moves the boxes by the part of the bitmap before the page and gives the page size in those pixels', () => {
    const render = { scaleX: 2, scaleY: 4, region: { x: -0.25, y: -0.125, width: 576.25, height: 720.125 }, dpi: 144 };
    const set = inPagePixels([{ area: 7, rect: { x: 10, y: 20, width: 30, height: 40 } }], render, PAGE);
    expect(set).toEqual({ width: 1152, height: 2880, components: [{ area: 7, rect: { x: 9.5, y: 19.5, width: 30, height: 40 } }] });
  });
});
