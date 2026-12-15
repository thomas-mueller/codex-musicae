import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { adaptiveBlockSizeFor, componentBoxRects, EMPTY_SYSTEM_MARKS } from '../core';
import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DETECTION_ENGINE } from '../ports/detection-engine';
import type { ExtractionParams } from '../ports/detection-engine';
import { err, ok } from '../ports/result';
import { CLOCK } from './clock';
import { DetectionService } from './detection.service';
import { DocumentStore } from './document.store';
import { FakeClock } from './testing/fake-clock';
import { fakeRenderer } from './testing/fake-renderer';

const PAGES = 2;
const PAGE_WIDTH = 600; // the fake renderer's page size
const PAGE_HEIGHT = 800;
const FEW = 3;
const FINE = { ...TUNABLES.detection.defaultParams, dpi: 200 };

const until = async (condition: () => boolean): Promise<void> => {
  for (let i = 0; i < 200 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
};

/** The engine finds `count()` components per call: one system-wide box in the upper left and specks of falling area. */
function setup(count: () => number | 'fail' = () => FEW) {
  const renderer = fakeRenderer('invalid', PAGES);
  const received: ExtractionParams[] = [];
  const engine = {
    extractComponents: vi.fn(async (bitmap: ImageBitmap, _signal: AbortSignal, params: ExtractionParams) => {
      const { width, height } = bitmap;
      bitmap.close();
      received.push(params);
      const found = count();
      if (found === 'fail') {
        return err('unknown' as const);
      }
      const components = Array.from({ length: found }, (_, i) => ({ rect: { x: 0, y: i, width: i === 0 ? width : 1, height: 1 }, area: found - i }));
      return ok({ width, height, components });
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: DETECTION_ENGINE, useValue: engine },
      { provide: APP_LIFECYCLE, useValue: { visible: signal(true), userActive: signal(false), batterySaver: signal<boolean | null>(null), onPause: () => () => undefined } },
      { provide: CLOCK, useValue: new FakeClock() },
    ],
  });
  const service = TestBed.inject(DetectionService);
  const open = async () => {
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    return doc;
  };
  const detected = async () => {
    const doc = await open();
    service.start(doc);
    await until(() => doc.detectionComplete());
    return doc;
  };
  /** The scales the page regions were rendered at (the fake renderer has no working raster). */
  const renderedScales = (): number[] => renderer.handles[0]!.renderRegion.mock.calls.map(([request]) => request.scale);
  return { service, open, detected, received, renderedScales };
}

const kept = (doc: DocumentStore, pageIndex: number): number => componentBoxRects(doc.detection.componentBoxes(pageIndex) ?? new Float32Array()).length;

describe('Component boxes of detected pages (DET-034)', () => {
  it('DET-034 every detected page keeps its component boxes in page space, also those that are no system', async () => {
    const { detected } = setup();
    const doc = await detected();
    for (let page = 0; page < PAGES; page++) {
      const boxes = componentBoxRects(doc.detection.componentBoxes(page)!);
      expect(boxes).toHaveLength(FEW);
      expect(boxes[0]!.width).toBeCloseTo(PAGE_WIDTH);
      expect(doc.detection.componentCount(page)).toBe(FEW);
    }
  });

  it('DET-034 a page keeps no more than the page limit of T:resources', async () => {
    const found = TUNABLES.resources.componentBoxesMaxPerPage + FEW;
    const { detected } = setup(() => found);
    const doc = await detected();
    expect(kept(doc, 0)).toBe(TUNABLES.resources.componentBoxesMaxPerPage);
    expect(doc.detection.componentCount(0)).toBe(found);
  });

  it('DET-034 the boxes of a completed re-run replace the old ones with its results', async () => {
    let count = FEW;
    const { service, detected } = setup(() => count);
    const doc = await detected();
    count = FEW + 1;
    service.redetect(doc, FINE);
    await until(() => doc.candidate() === null);
    expect([kept(doc, 0), kept(doc, 1)]).toEqual([FEW + 1, FEW + 1]);
  });

  it('DET-034 a cancelled re-run leaves the boxes of the active run', async () => {
    let count = FEW;
    const { service, detected } = setup(() => count);
    const doc = await detected();
    count = FEW + 1;
    service.redetect(doc, FINE);
    service.cancelCandidate(doc);
    expect([kept(doc, 0), kept(doc, 1)]).toEqual([FEW, FEW]);
  });

  it('DET-034 a failed page keeps no boxes', async () => {
    const { detected } = setup(() => 'fail');
    const doc = await detected();
    expect(doc.detection.states()).toEqual(['failed', 'failed']);
    expect(doc.detection.componentBoxes(0)).toBeNull();
  });

  it('DET-034 closing the document releases the boxes', async () => {
    const { detected } = setup();
    const doc = await detected();
    await doc.dispose();
    expect(doc.detection.componentBoxes(0)).toBeNull();
  });

  it('DET-034 a new run starts without the old boxes', async () => {
    const { detected } = setup();
    const doc = await detected();
    doc.detection.reset(PAGES);
    expect(doc.detection.componentBoxes(0)).toBeNull();
    expect(doc.detection.componentCount(0)).toBe(0);
  });

  it('DET-034 pages restored from embedded data have no boxes', async () => {
    const { open } = setup();
    const doc = await open();
    doc.hydrateFromMetadata({
      schemaVersion: TUNABLES.saving.schemaVersion,
      appVersion: 'test',
      pageCount: PAGES,
      detection: { params: TUNABLES.detection.defaultParams, pages: [{ pageIndex: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, state: 'done', systems: [] }] },
      marks: EMPTY_SYSTEM_MARKS,
      aspectRatio: {},
    });
    expect(doc.detection.componentBoxes(0)).toBeNull();
  });
});

describe('Extraction parameters of a run (DET-033)', () => {
  it('DET-033 DET-004 each resolution renders at its scale with the block size scaled to it; C stays', async () => {
    const { service, detected, received, renderedScales } = setup();
    const doc = await detected();
    for (const dpi of [100, 150, 200] as const) {
      const block = adaptiveBlockSizeFor(dpi, TUNABLES.detection.adaptiveBlockReference, TUNABLES.detection.adaptiveBlockSizeMin);
      const before = received.length;
      service.redetect(doc, { ...TUNABLES.detection.defaultParams, dpi });
      await until(() => doc.candidate() === null);
      expect(received.slice(before).map((p) => [p.blockSize, p.c])).toEqual(Array(PAGES).fill([block, TUNABLES.detection.adaptiveC]));
      expect(renderedScales().slice(before)).toEqual(Array(PAGES).fill(dpi / TUNABLES.detection.pointsPerInch));
    }
  });
});
