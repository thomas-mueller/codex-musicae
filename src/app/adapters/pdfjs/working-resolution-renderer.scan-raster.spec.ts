import { describe, expect, it, vi } from 'vitest';

import { TUNABLES } from '../../../config/tunables';
import type { PdfDocumentHandle, PdfRenderer, RawPicture, RenderRequest, ScanImage } from '../../ports/pdf-renderer';
import type { PictureRasterizer, RasterLayout } from '../../ports/picture-rasterizer';
import { err, ok } from '../../ports/result';
import { WorkingResolutionRenderer } from './working-resolution-renderer';

const PAGE = { width: 600, height: 800 };
const SCALE = TUNABLES.resources.workingLongSidePx / PAGE.height;
const NEVER = new AbortController().signal;
const SAMPLES: RawPicture = { data: new Uint8Array(1), width: 1, height: 1, format: 'gray1' };
const SCAN = { widthPx: 1200, heightPx: 1600, rect: { x: 60, y: 80, width: 480, height: 640 } };

interface Setup {
  readonly found?: ScanImage | null;
  readonly fails?: boolean;
}

async function setup({ found = { scan: SCAN, pixels: SAMPLES }, fails = false }: Setup = {}) {
  const renders: RenderRequest[] = [];
  const wanted: boolean[] = [];
  const handle: PdfDocumentHandle = {
    pageCount: 1,
    getPageInfo: (pageIndex) => Promise.resolve(ok({ pageIndex, box: { view: [0, 0, PAGE.width, PAGE.height], rotate: 0 }, ...PAGE })),
    renderRegion: (req) => {
      renders.push(req);
      return Promise.resolve(ok({ width: 1, height: 1, close: vi.fn() } as unknown as ImageBitmap));
    },
    scanImage: (_pageIndex, wantsPixels) => {
      const large = { ...SCAN, widthPx: TUNABLES.detection.originalResolution.maxScanPixels, heightPx: 2 };
      wanted.push(wantsPixels(SCAN), wantsPixels(large));
      return Promise.resolve(ok(found));
    },
    destroy: () => Promise.resolve(),
  };
  const source: PdfRenderer = { open: () => Promise.resolve(ok(handle)) };
  const layouts: RasterLayout[] = [];
  const rasterizer: PictureRasterizer = {
    rasterize: (_picture, layout) => {
      layouts.push(layout);
      return Promise.resolve(fails ? err('out-of-memory') : ok({ data: new Uint8ClampedArray(4), width: layout.width, height: layout.height }));
    },
  };
  const renderer = new WorkingResolutionRenderer(source, {
    rasterizer,
    probe: () => Promise.resolve(null),
    createPixelBitmap: ({ width, height }) => Promise.resolve({ width, height, close: vi.fn() } as unknown as ImageBitmap),
    copyBitmap: (original) => Promise.resolve({ width: original.width, height: original.height, close: vi.fn() } as unknown as ImageBitmap),
  });
  const opened = await renderer.open(new Uint8Array([1]));
  if (!opened.ok) throw new Error('open failed');
  return { renderer, handle: opened.value, renders, layouts, wanted };
}

describe('WorkingResolutionRenderer: rasters of plain scans', () => {
  it('DET-037 NFR-025 NFR-028 the working raster of a plain scan is made from its samples, without a render', async () => {
    const { renderer, handle, renders, layouts } = await setup();
    const raster = await handle.renderWorkingRaster!(0, NEVER);
    expect(raster.ok && [raster.value.bitmap.width, raster.value.bitmap.height]).toEqual([PAGE.width * SCALE, PAGE.height * SCALE]);
    expect(layouts).toEqual([
      { width: PAGE.width * SCALE, height: TUNABLES.resources.workingLongSidePx, x: 60 * SCALE, y: 80 * SCALE, pictureWidth: 480 * SCALE, pictureHeight: 640 * SCALE },
    ]);
    expect(renders).toEqual([]);
    expect(renderer.stats).toMatchObject({ sourceRenders: 1, scanRasters: 1 });
  });

  it('DET-037 samples are asked for only up to the size limit', async () => {
    const { handle, wanted } = await setup();
    await handle.renderWorkingRaster!(0, NEVER);
    expect(wanted).toEqual([true, false]);
  });

  for (const [name, options] of [
    ['the page has no scan', { found: null }],
    ['the page shows more than its scan', { found: { scan: SCAN, pixels: null } }],
    ['rasterizing fails', { fails: true }],
  ] as const) {
    it(`DET-037 the page is rendered where ${name}`, async () => {
      const { renderer, handle, renders } = await setup(options);
      expect((await handle.renderWorkingRaster!(0, NEVER)).ok).toBe(true);
      expect(renders).toHaveLength(1);
      expect(renderer.stats.scanRasters).toBe(0);
    });
  }
});
