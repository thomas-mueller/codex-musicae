import { describe, expect, it } from 'vitest';

import { MAX_PIXELS, PAGE, RULES, scanCases, firstLookCases } from './fixtures/scan-resolution.cases';
import { inPagePixels, scanRender, mayHaveScanNear } from './scan-resolution';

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

describe('mayHaveScanNear', () => {
  for (const { id, name, widths, wanted, look } of firstLookCases) {
    it(`DET-036 ${id} ${name}`, () => {
      expect(mayHaveScanNear(widths, PAGE.width, wanted, RULES, POINTS_PER_INCH)).toBe(look);
    });
  }
});

describe('inPagePixels', () => {
  it('DET-036 moves the boxes by the part of the bitmap before the page and gives the page size in those pixels', () => {
    const render = { scaleX: 2, scaleY: 4, region: { x: -0.25, y: -0.125, width: 576.25, height: 720.125 }, dpi: 144 };
    const set = inPagePixels([{ area: 7, rect: { x: 10, y: 20, width: 30, height: 40 } }], render, PAGE);
    expect(set).toEqual({ width: 1152, height: 2880, components: [{ area: 7, rect: { x: 9.5, y: 19.5, width: 30, height: 40 } }] });
  });
});
