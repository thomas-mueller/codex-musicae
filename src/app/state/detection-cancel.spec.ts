import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { EMPTY_SYSTEM_MARKS, parseMetadata, serializeMetadata } from '../core';
import type { Rect } from '../core';
import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DETECTION_ENGINE } from '../ports/detection-engine';
import { ok } from '../ports/result';
import { CLOCK } from './clock';
import { DetectionService } from './detection.service';
import { DocumentStore } from './document.store';
import { fakeBitmap } from './testing/fake-bitmap';
import { FakeClock } from './testing/fake-clock';
import { fakeRenderer } from './testing/fake-renderer';

const PAGES = 3;
const SYSTEM: Rect = { x: 50, y: 100, width: 500, height: 60 };
const OTHER = { ...TUNABLES.detection.defaultParams, dpi: 200 };

const until = async (condition: () => boolean): Promise<void> => {
  for (let i = 0; i < 400 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

/** Every page has one system. With `holding`, the engine answers only when `release` is called, once per page. */
async function setup() {
  let holding = false;
  const waiting: Array<() => void> = [];
  let scale = 1;
  const engine = {
    extractComponents: vi.fn(async (bitmap: ImageBitmap) => {
      const { width, height } = bitmap;
      bitmap.close();
      if (holding) {
        await new Promise<void>((resolve) => waiting.push(resolve));
      }
      const rect = { x: SYSTEM.x * scale, y: SYSTEM.y * scale, width: SYSTEM.width * scale, height: SYSTEM.height * scale };
      return ok({ width, height, components: [{ rect, area: Math.round(rect.width * rect.height) }] });
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: DETECTION_ENGINE, useValue: engine },
      { provide: APP_LIFECYCLE, useValue: { visible: signal(true), userActive: signal(false), batterySaver: signal<boolean | null>(null), onPause: () => () => undefined } },
      { provide: CLOCK, useValue: new FakeClock() },
    ],
  });
  const renderer = fakeRenderer('invalid', PAGES);
  const service = TestBed.inject(DetectionService);
  const doc = new DocumentStore('t1', renderer);
  await doc.load(new Uint8Array([1]));
  renderer.handles[0]!.renderRegion.mockImplementation((req) => {
    scale = req.scale;
    return Promise.resolve(ok(fakeBitmap(req.region.width * req.scale, req.region.height * req.scale)));
  });
  const release = async (): Promise<void> => {
    await until(() => waiting.length > 0);
    waiting.shift()!();
  };
  const hold = (on = true) => (holding = on);
  /** The first detection with page 0 finished and page 1 in the engine. */
  const startAndFinishOnePage = async (): Promise<void> => {
    hold();
    service.start(doc);
    await release();
    await until(() => doc.detection.states()[1] === 'running');
  };
  /** Lets the engine answer what it still holds: results that arrive after a cancel. */
  const answerLate = async (): Promise<void> => {
    hold(false);
    waiting.splice(0).forEach((resolve) => resolve());
    await settle();
  };
  const run = async (): Promise<void> => {
    service.start(doc);
    await until(() => doc.detectionComplete());
  };
  return { service, doc, hold, run, startAndFinishOnePage, answerLate };
}

describe('Cancelling a detection', () => {
  it('DET-038 the first detection keeps the finished pages and skips the others; a late result is dropped', async () => {
    const { service, doc, startAndFinishOnePage, answerLate } = await setup();
    await startAndFinishOnePage();
    service.cancel(doc);
    expect(doc.detectionComplete()).toBe(true);
    expect(doc.detectionFinished()).toBe(true);
    await answerLate();
    expect(doc.detection.states()).toEqual(['done', 'skipped', 'skipped']);
    expect(doc.systems()).toHaveLength(1);
    expect(doc.slides()).toHaveLength(1);
    expect(doc.knownSystemCounts()).toEqual([1]);
  });

  it('SAV-020 a cancelled first detection is saved with its skipped pages and opens again without a run', async () => {
    const { service, doc, startAndFinishOnePage, answerLate } = await setup();
    await startAndFinishOnePage();
    service.cancel(doc);
    await answerLate();
    const parsed = parseMetadata(serializeMetadata(doc.buildMetadata('v')), TUNABLES.playingOrder.maxLength);
    expect(parsed.kind).toBe('ok');
    const reopened = new DocumentStore('t2', fakeRenderer('invalid', PAGES));
    await reopened.load(new Uint8Array([1]));
    expect(parsed.kind === 'ok' && reopened.hydrateFromMetadata(parsed.value)).toBe(true);
    expect(reopened.detection.states()).toEqual(['done', 'skipped', 'skipped']);
  });

  it('SAV-020 without a processed page nothing about the detection is saved', async () => {
    const { service, doc, hold, answerLate } = await setup();
    hold();
    service.start(doc);
    await until(() => doc.detection.states()[0] === 'running');
    service.cancel(doc);
    await answerLate();
    expect(doc.detection.states()).toEqual(['skipped', 'skipped', 'skipped']);
    expect(doc.detectionSavable()).toBe(false);
    expect(doc.buildMetadata('v').detection).toBeNull();
  });

  it('DET-038 MRK-014 a rerun of a skipped page fills it and keeps its marks; undo skips it again', async () => {
    const { service, doc, startAndFinishOnePage, answerLate } = await setup();
    await startAndFinishOnePage();
    service.cancel(doc);
    await answerLate();
    const marks = { ...EMPTY_SYSTEM_MARKS, stops: [{ at: { pageIndex: 1, system: 1 } }] };
    doc.replaceMarks(marks);
    service.rerun(doc, 'page', 1);
    await until(() => doc.candidate() === null);
    expect(doc.detection.states()).toEqual(['done', 'done', 'skipped']);
    expect(doc.systemMarks()).toEqual(marks);
    doc.edits.undo();
    expect(doc.detection.states()).toEqual(['done', 'skipped', 'skipped']);
  });

  it('DET-038 DET-015 a rerun of all pages fills every skipped page', async () => {
    const { service, doc, startAndFinishOnePage, answerLate } = await setup();
    await startAndFinishOnePage();
    service.cancel(doc);
    await answerLate();
    service.rerun(doc, 'all', 0);
    await until(() => doc.candidate() === null);
    expect(doc.detection.states()).toEqual(['done', 'done', 'done']);
  });

  it('DET-038 SAV-016 waiting V1 marks keep waiting while pages are skipped, and the detection is not saved', async () => {
    const { service, doc, startAndFinishOnePage, answerLate } = await setup();
    doc.hydrateFromMetadata(
      { schemaVersion: 3, appVersion: 'v', pageCount: PAGES, detection: null, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {} },
      { jumps: [], breaks: [1], stops: [], nextJumpId: 1 },
    );
    await startAndFinishOnePage();
    service.cancel(doc);
    await answerLate();
    expect(doc.marksPending()).toBe(true);
    expect(doc.detectionSavable()).toBe(false);
  });

  for (const scope of ['all', 'page'] as const) {
    it(`DET-038 cancelling a rerun of ${scope === 'all' ? 'all pages' : 'one page'} keeps the results before it, without a change`, async () => {
      const { service, doc, hold, run, answerLate } = await setup();
      await run();
      const pages = doc.detection.pages();
      const changes: string[] = [];
      doc.changes.subscribe((change) => changes.push(change.type));
      hold();
      doc.paramsEdit.set({ pageIndex: 0, params: OTHER });
      service.rerun(doc, scope, 0);
      await until(() => doc.candidate()!.states().includes('running'));
      service.cancel(doc);
      await answerLate();
      expect(doc.candidate()).toBeNull();
      expect(doc.detectionFinished()).toBe(true);
      expect(doc.detection.pages()).toBe(pages);
      expect(doc.detection.params()).toEqual(TUNABLES.detection.defaultParams);
      expect(changes).toEqual([]);
    });
  }

  it('DET-015 SAV-012 an applied rerun of all pages is a change', async () => {
    const { service, doc, run } = await setup();
    await run();
    const changes: string[] = [];
    doc.changes.subscribe((change) => changes.push(change.type));
    service.rerun(doc, 'all', 0);
    await until(() => doc.candidate() === null);
    expect(changes).toEqual(['change']);
  });

  it('ORG-064 a detection of all pages that ran through is confirmed for a moment, a cancelled one is not', async () => {
    const { service, doc, startAndFinishOnePage, answerLate } = await setup();
    const clock = TestBed.inject(CLOCK) as FakeClock;
    await startAndFinishOnePage();
    service.cancel(doc);
    await answerLate();
    expect(service.justFinished()).toBeNull();
    service.rerun(doc, 'all', 0);
    await until(() => service.justFinished() === doc);
    clock.advance(TUNABLES.detection.doneConfirmationMs);
    expect(service.justFinished()).toBeNull();
    service.start(doc);
    await until(() => service.justFinished() === doc);
  });

  it('DET-038 with nothing running, cancel does nothing', async () => {
    const { service, doc, run } = await setup();
    await run();
    service.cancel(doc);
    expect(doc.detection.states()).toEqual(['done', 'done', 'done']);
  });
});
