import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { adaptiveBlockSizeFor, componentBoxRects } from '../core';
import type { DetectionParams, PageScan } from '../core';
import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DETECTION_ENGINE } from '../ports/detection-engine';
import type { ExtractionParams } from '../ports/detection-engine';
import type { RawPicture, RenderRequest } from '../ports/pdf-renderer';
import { err, ok } from '../ports/result';
import { CLOCK } from './clock';
import { DetectionService } from './detection.service';
import { DocumentStore } from './document.store';
import { ResourceGovernor } from './resource-governor';
import { fakeBitmap } from './testing/fake-bitmap';
import { FakeClock } from './testing/fake-clock';
import { fakeRenderer } from './testing/fake-renderer';

const PAGE = { width: 600, height: 800 }; // the fake renderer's page size in points
/** A scan of the whole page at `dpi` dots per inch. */
const POINTS_PER_INCH = TUNABLES.detection.pointsPerInch;
const CONFIGURED_DPI = TUNABLES.detection.defaultParams.dpi;
const NEAR_DPI = CONFIGURED_DPI + 1; // within the tolerance
const EDGE_DPI = Math.round(CONFIGURED_DPI * (1 + TUNABLES.detection.originalResolution.tolerance)); // the end of the tolerance
const FAR_DPI = 2 * CONFIGURED_DPI;
/** A configured resolution that a scan of `FAR_DPI` is close to. */
const CONFIGURED_NEAR_FAR_DPI = Math.round(FAR_DPI * (1 - TUNABLES.detection.originalResolution.tolerance / 2));
const blockSizeAt = (dpi: number): number =>
  adaptiveBlockSizeFor(dpi, TUNABLES.detection.adaptiveBlockReference, TUNABLES.detection.adaptiveBlockSizeMin);
const scanAt = (dpi: number): PageScan => ({ widthPx: Math.round((PAGE.width * dpi) / POINTS_PER_INCH), heightPx: Math.round((PAGE.height * dpi) / POINTS_PER_INCH), rect: { x: 0, y: 0, ...PAGE } });

const until = async (condition: () => boolean): Promise<void> => {
  for (let i = 0; i < 200 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
};

/** One page; the engine reports one box over the middle half of the bitmap it is given. */
async function detect(scan: PageScan | null | 'error', params: DetectionParams = TUNABLES.detection.defaultParams, failFirst = false, widths: readonly number[] | null = null, onlyPicture = false, decodedShare = 1) {
  const renderer = fakeRenderer('invalid', 1);
  const extractions: ExtractionParams[] = [];
  const engine = {
    extractComponents: vi.fn(async (image: ImageBitmap | RawPicture, _signal: AbortSignal, given: ExtractionParams) => {
      const size = given.target ?? { width: image.width, height: image.height };
      if ('close' in image) image.close();
      extractions.push(given);
      if (failFirst && extractions.length === 1) {
        return err('unknown' as const);
      }
      const rect = { x: 0, y: size.height / 4, width: size.width, height: size.height / 2 };
      return ok({ ...size, components: [{ rect, area: rect.width * rect.height }] });
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: DETECTION_ENGINE, useValue: engine },
      { provide: APP_LIFECYCLE, useValue: { pausesWhenHidden: false, visible: signal(true), userActive: signal(false), batterySaver: signal<boolean | null>(null), onPause: () => () => undefined } },
      { provide: CLOCK, useValue: new FakeClock() },
    ],
  });
  const service = TestBed.inject(DetectionService);
  const doc = new DocumentStore('t1', renderer);
  await doc.load(new Uint8Array([1]));
  doc.pageImageWidths = widths === null ? null : [widths];
  const handle = renderer.handles[0]!;
  const requests: RenderRequest[] = [];
  handle.renderRegion.mockImplementation((request) => {
    requests.push(request);
    return Promise.resolve(ok(fakeBitmap(Math.ceil(request.region.width * request.scale), Math.ceil(request.region.height * (request.scaleY ?? request.scale)))));
  });
  handle.scanImage = vi.fn((_page: number, wantsPixels: (found: PageScan) => boolean) => {
    if (scan === 'error') return Promise.resolve(err('unknown' as const));
    const samples = (width: number, height: number): RawPicture => ({ data: new Uint8Array(1), width, height, format: 'gray1' });
    const pixels = scan && onlyPicture && wantsPixels(scan) ? samples(Math.floor(scan.widthPx * decodedShare), Math.floor(scan.heightPx * decodedShare)) : null;
    return Promise.resolve(ok(scan && { scan, pixels }));
  });
  service.start(doc);
  await until(() => doc.detectionComplete());
  if (params !== TUNABLES.detection.defaultParams) {
    requests.length = 0;
    extractions.length = 0;
    service.redetect(doc, params);
    await until(() => doc.candidate() === null);
  }
  return { doc, requests, extractions, scanImage: handle.scanImage };
}

const DEFAULT_SCALE = CONFIGURED_DPI / POINTS_PER_INCH;

describe('Detection at the scan\'s own resolution', () => {
  it('DET-036 renders a scan close to the resolution from the source, pixel for pixel, and gives it to the engine unresized', async () => {
    const scan = scanAt(NEAR_DPI);
    const { doc, requests, extractions } = await detect(scan);
    expect(requests).toEqual([{ pageIndex: 0, region: { x: 0, y: 0, ...PAGE }, scale: scan.widthPx / PAGE.width, scaleY: scan.heightPx / PAGE.height, fromSource: true }]);
    expect(extractions).toHaveLength(1);
    expect(extractions[0]!.target).toBeUndefined();
    const [system] = doc.systems();
    expect(system?.box.y).toBeCloseTo(PAGE.height / 4, 0);
    expect(system?.box.height).toBeCloseTo(PAGE.height / 2, 0);
    expect(componentBoxRects(doc.detection.componentBoxes(0)!)[0]!.width).toBeCloseTo(PAGE.width, 0);
  });

  it('DET-036 DET-033 the block size follows the resolution of the scan, the saved set the configured one', async () => {
    const { doc, extractions } = await detect(scanAt(EDGE_DPI));
    expect(extractions[0]!.blockSize).toBe(blockSizeAt(EDGE_DPI)); // the reference block size, scaled to the scan's resolution
    expect(doc.detection.params().dpi).toBe(CONFIGURED_DPI);
  });

  it('DET-036 the resolution that counts is the one configured for the run', async () => {
    const { requests } = await detect(scanAt(FAR_DPI), { ...TUNABLES.detection.defaultParams, dpi: CONFIGURED_NEAR_FAR_DPI });
    expect(requests.map((r) => r.fromSource)).toEqual([true]);
  });

  for (const [name, scan] of [['a scan far from the resolution', scanAt(FAR_DPI)], ['no scan', null], ['a page that cannot be read', 'error']] as const) {
    it(`DET-036 ${name} is detected as before`, async () => {
      const { requests, doc } = await detect(scan);
      expect(requests).toHaveLength(1);
      expect(requests[0]!.fromSource).toBeUndefined();
      expect(requests[0]!.scale).toBe(DEFAULT_SCALE);
      expect(doc.systems()).toHaveLength(1);
    });
  }

  it('DET-036 a page none of whose pictures can qualify is not read for its scan', async () => {
    const { requests, scanImage } = await detect(scanAt(FAR_DPI), TUNABLES.detection.defaultParams, false, [100]);
    expect(scanImage).not.toHaveBeenCalled();
    expect(requests.map((r) => r.fromSource)).toEqual([undefined]);
  });

  it('DET-036 a page with a picture that can qualify is read for its scan', async () => {
    const { requests, scanImage } = await detect(scanAt(NEAR_DPI), TUNABLES.detection.defaultParams, false, [scanAt(NEAR_DPI).widthPx]);
    expect(scanImage).toHaveBeenCalledTimes(1);
    expect(requests.map((r) => r.fromSource)).toEqual([true]);
  });

  for (const [name, dpi, blockSize, target] of [
    ['near the resolution stay as they are', EDGE_DPI, blockSizeAt(EDGE_DPI), undefined],
    ['of a finer scan are reduced once, in the engine', FAR_DPI, blockSizeAt(CONFIGURED_DPI), { width: Math.round(PAGE.width * DEFAULT_SCALE), height: Math.round(PAGE.height * DEFAULT_SCALE) }],
  ] as const) {
    it(`DET-037 the pixels of a page that is only its scan ${name}, without any render`, async () => {
      const { requests, extractions, doc } = await detect(scanAt(dpi), TUNABLES.detection.defaultParams, false, null, true);
      expect(requests).toEqual([]);
      expect(extractions).toEqual([{ blockSize, c: TUNABLES.detection.adaptiveC, ...(target ? { target } : {}) }]);
      const [system] = doc.systems();
      expect(system?.box.y).toBeCloseTo(PAGE.height / 4, 0);
      expect(system?.box.height).toBeCloseTo(PAGE.height / 2, 0);
    });
  }

  it('DET-037 the resolution that counts is that of the samples there are', async () => {
    const { extractions } = await detect(scanAt(2 * EDGE_DPI), TUNABLES.detection.defaultParams, false, null, true, 0.5);
    expect(extractions).toEqual([{ blockSize: blockSizeAt(EDGE_DPI), c: TUNABLES.detection.adaptiveC }]); // read at the end of the tolerance: as they are
  });

  it('DET-037 DET-018 pixels that fail are followed by the ordinary way', async () => {
    const { requests, doc } = await detect(scanAt(FAR_DPI), TUNABLES.detection.defaultParams, true, null, true);
    expect(requests.map((r) => r.fromSource)).toEqual([undefined]);
    expect(doc.detection.states()).toEqual(['done']);
  });

  it('DET-036 DET-018 a page that fails at the scan resolution is retried the ordinary way', async () => {
    const { requests, doc } = await detect(scanAt(NEAR_DPI), TUNABLES.detection.defaultParams, true);
    expect(requests.map((r) => r.fromSource)).toEqual([true, undefined]);
    expect(doc.detection.states()).toEqual(['done']);
  });

  it('DET-036 NFR-010 under memory pressure the page is reduced as ever', async () => {
    const cooldown = TUNABLES.resources.governorEscalateCooldownMs;
    const clock = new FakeClock();
    TestBed.overrideProvider(CLOCK, { useValue: clock });
    const governor = { renderScaleFactor: () => TUNABLES.resources.governorLowResFactor, level: signal(2), reportFailure: () => undefined, prefetchNeighbors: () => 0, cooldown };
    TestBed.overrideProvider(ResourceGovernor, { useValue: governor });
    const { requests } = await detect(scanAt(NEAR_DPI));
    expect(requests[0]!.fromSource).toBeUndefined();
  });
});
