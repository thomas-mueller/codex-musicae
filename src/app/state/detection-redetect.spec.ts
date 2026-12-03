import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { EMPTY_SYSTEM_MARKS } from '../core';
import type { Rect } from '../core';
import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DETECTION_ENGINE } from '../ports/detection-engine';
import { err, ok } from '../ports/result';
import { CLOCK } from './clock';
import { DetectionService } from './detection.service';
import { DocumentStore } from './document.store';
import { fakeBitmap } from './testing/fake-bitmap';
import { FakeClock } from './testing/fake-clock';
import { fakeRenderer } from './testing/fake-renderer';
import { addJump, toggleBreak, toggleStop } from '../../testing/junction-edits';

const SYSTEM_INK = 0.3; // share of a system box that is ink
const PAGES = 2;
const FIRST: Rect = { x: 50, y: 100, width: 500, height: 60 };
const SECOND: Rect = { x: 50, y: 300, width: 500, height: 60 };
const ACTIVE = TUNABLES.detection.defaultParams;
/** So much finer that even the retry after a failure stays above the active resolution. */
const NEW = { ...ACTIVE, dpi: 300 };

const until = async (condition: () => boolean): Promise<void> => {
  for (let i = 0; i < 400 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
};

/**
 * The engine finds one system per page with the active parameters and `candidateSystems` per page with the new ones (a list gives the
 * number page by page).
 */
function setup(candidateSystems: 1 | 2 | 'fail' | readonly (1 | 2)[]) {
  let candidatePage = 0;
  const renderer = fakeRenderer('invalid', PAGES);
  const lifecycle = { visible: signal(true), userActive: signal(false), batterySaver: signal<boolean | null>(null), onPause: () => () => undefined };
  let lastScale = 1;
  let gate: Promise<void> | null = null;
  // The retry after a failure renders smaller (retryScaleFactor) but still above the active run's scale.
  const isCandidateCall = () => lastScale > ACTIVE.dpi / TUNABLES.detection.pointsPerInch;
  const engine = {
    extractComponents: vi.fn(async (bitmap: ImageBitmap) => {
      const { width, height } = bitmap;
      bitmap.close();
      const candidate = isCandidateCall();
      if (candidate && gate) {
        await gate;
      }
      if (candidate && candidateSystems === 'fail') {
        return err('unknown' as const);
      }
      const perPage = typeof candidateSystems === 'object' ? candidateSystems[candidatePage++ % PAGES] : candidateSystems;
      const rects = candidate && perPage === 2 ? [FIRST, SECOND] : [FIRST];
      const components = rects.map((r) => ({
        rect: { x: r.x * lastScale, y: r.y * lastScale, width: r.width * lastScale, height: r.height * lastScale },
        area: Math.round(r.width * r.height * lastScale * lastScale * SYSTEM_INK),
      }));
      return ok({ width, height, components });
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: DETECTION_ENGINE, useValue: engine },
      { provide: APP_LIFECYCLE, useValue: lifecycle },
      { provide: CLOCK, useValue: new FakeClock() },
    ],
  });
  const service = TestBed.inject(DetectionService);
  const open = async (): Promise<DocumentStore> => {
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    renderer.handles[0]!.renderRegion.mockImplementation((req) => {
      lastScale = req.scale;
      return Promise.resolve(ok(fakeBitmap(req.region.width * req.scale, req.region.height * req.scale)));
    });
    service.start(doc);
    await until(() => doc.detectionComplete());
    return doc;
  };
  const hold = (): (() => void) => {
    let release!: () => void;
    gate = new Promise<void>((resolve) => (release = resolve));
    return () => {
      gate = null;
      release();
    };
  };
  return { service, open, hold, engine };
}

describe('DetectionService re-run', () => {
  it('DET-015 an unchanged system count keeps jumps, breaks and stops and swaps in the new results', async () => {
    const { service, open } = setup(1);
    const doc = await open();
    addJump(doc, { origin: 2, target: 0, pass: 2 });
    toggleBreak(doc, 1);
    const marks = doc.positionInput();
    service.redetect(doc, NEW);
    await until(() => doc.candidate() === null);
    expect(doc.detection.params()).toEqual(NEW);
    expect(doc.positionInput()).toBe(marks);
    expect(doc.junctionCount()).toBe(PAGES);
  });

  it('DET-015 a changed system count clears the marks', async () => {
    const { service, open } = setup(2);
    const doc = await open();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    toggleStop(doc, 1);
    service.redetect(doc, NEW);
    await until(() => doc.candidate() === null);
    expect(doc.junctionCount()).toBe(PAGES * 2);
    expect(doc.positionInput().jumps).toEqual([]);
    expect(doc.positionInput().stops).toEqual([]);
  });

  it('DET-015 failed pages of the candidate count as pages without systems', async () => {
    const { service, open } = setup('fail');
    const doc = await open();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    service.redetect(doc, NEW);
    await until(() => doc.candidate() === null);
    expect(doc.junctionCount()).toBe(0);
    expect(doc.positionInput().jumps).toEqual([]);
  });

  it('DET-015 the old results stay displayed and usable until the swap; progress shows the candidate', async () => {
    const { service, open, hold } = setup(2);
    const doc = await open();
    const barsBefore = doc.bars();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    const release = hold();
    service.redetect(doc, NEW);
    await until(() => doc.candidate()!.states().includes('running'));
    expect(doc.bars()).toEqual(barsBefore);
    expect(doc.detection.params()).toEqual(ACTIVE);
    expect(doc.detectionComplete()).toBe(false);
    expect(doc.detectionProgress()).toEqual({ done: 0, total: PAGES });
    expect(toggleBreak(doc, 1)).toBeUndefined(); // still editable on the old bars
    expect(doc.positionInput().breaks).toEqual([1]);
    release();
    await until(() => doc.candidate() === null);
    expect(doc.detection.params()).toEqual(NEW);
    expect(doc.detectionComplete()).toBe(true);
    expect(doc.positionInput().breaks).toEqual([]); // 4 systems now: the count changed
  });

  it('DET-015 a newer re-run supersedes the pending candidate; the old results stay until the newest completes', async () => {
    const { service, open, hold } = setup(2);
    const doc = await open();
    const release = hold();
    service.redetect(doc, NEW);
    await until(() => doc.candidate() !== null);
    const first = doc.candidate();
    service.redetect(doc, NEW);
    expect(doc.candidate()).not.toBe(first);
    expect(doc.detection.params()).toEqual(ACTIVE);
    release();
    await until(() => doc.candidate() === null);
    expect(doc.detection.params()).toEqual(NEW);
    expect(first?.states().every((s) => s === 'done')).toBe(false);
  });

  it('DET-015 cancelCandidate and stop drop the candidate and leave the active results alone', async () => {
    const { service, open, hold } = setup(2);
    const doc = await open();
    const bars = doc.bars();
    hold();
    service.redetect(doc, NEW);
    await until(() => doc.candidate() !== null);
    service.cancelCandidate(doc);
    expect(doc.candidate()).toBeNull();
    service.redetect(doc, NEW);
    service.stop(doc);
    expect(doc.candidate()).toBeNull();
    expect(doc.bars()).toEqual(bars);
    expect(doc.detection.params()).toEqual(ACTIVE);
  });
});

describe('DetectionService re-run: marks page by page', () => {
  const page = (pageIndex: number, systems: readonly Rect[]) => ({ pageIndex, width: 600, height: 800, systems: [...systems] });
  const rerun = async (service: DetectionService, doc: DocumentStore): Promise<void> => {
    service.redetect(doc, NEW);
    await until(() => doc.candidate() === null);
  };

  it('MRK-014 a page with another system count loses its marks, the other page keeps them', async () => {
    const { service, open } = setup([1, 2]);
    const doc = await open();
    addJump(doc, { origin: 2, target: 0, pass: 1 }); // from the system of page 1
    toggleStop(doc, 1); // on the system of page 0
    await rerun(service, doc);
    expect(doc.junctionCount()).toBe(3);
    expect(doc.positionInput()).toMatchObject({ jumps: [], stops: [1] });
  });

  it('MRK-014 the same total with another distribution clears the marks of the changed pages', async () => {
    const { service, open } = setup([1, 2]);
    const doc = await open();
    doc.detection.finish(0, 'done', page(0, [FIRST, SECOND])); // two systems on page 0, one on page 1
    toggleStop(doc, 1);
    toggleBreak(doc, 2);
    await rerun(service, doc);
    expect(doc.junctionCount()).toBe(3);
    expect(doc.positionInput()).toMatchObject({ stops: [], breaks: [] });
  });

  it('MRK-014 a page the old run had not finished keeps its marks: its old count is unknown', async () => {
    const { service, open } = setup(2);
    const doc = await open();
    doc.replaceMarks({ ...doc.systemMarks(), bookmarks: [{ id: 1, at: { pageIndex: 1, system: 1 } }], nextBookmarkId: 2 });
    doc.detection.reset(PAGES);
    doc.detection.finish(0, 'done', page(0, [FIRST]));
    await rerun(service, doc);
    expect(doc.systemMarks().bookmarks).toHaveLength(1);
  });

  it('MRK-014 SAV-016 a re-run while V1 marks wait deletes nothing; they are migrated against its result', async () => {
    const { service, open } = setup(2);
    const doc = await open();
    doc.hydrateFromMetadata(
      { schemaVersion: 2, appVersion: 'v', pageCount: PAGES, detection: null, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {} },
      { jumps: [], breaks: [], stops: [3], nextJumpId: 1 },
    );
    doc.detection.reset(PAGES);
    doc.detection.finish(0, 'done', page(0, [FIRST]));
    expect(doc.marksPending()).toBe(true);
    await rerun(service, doc);
    expect(doc.marksPending()).toBe(false);
    expect(doc.systemMarks().stops).toStrictEqual([{ at: { pageIndex: 1, system: 1 } }]);
  });

  it('ANN-015 a re-run drops the history steps on a changed page and keeps those on the other pages', async () => {
    const { service, open } = setup([1, 2]);
    const doc = await open();
    doc.addMark({ kind: 'bookmark', at: { pageIndex: 0, system: 1 } });
    doc.addMark({ kind: 'bookmark', at: { pageIndex: 1, system: 1 } });
    await rerun(service, doc);
    expect(doc.edits.organization.history().undo.map((step) => step.pages)).toEqual([[0]]);
    doc.edits.organization.undo();
    expect(doc.systemMarks().bookmarks).toEqual([]);
  });

  it('ANN-015 a re-run with unchanged system counts keeps every history step', async () => {
    const { service, open } = setup(1);
    const doc = await open();
    doc.addMark({ kind: 'bookmark', at: { pageIndex: 0, system: 1 } });
    doc.addMark({ kind: 'bookmark', at: { pageIndex: 1, system: 1 } });
    await rerun(service, doc);
    expect(doc.edits.organization.history().undo).toHaveLength(2);
    doc.edits.organization.undo();
    expect(doc.systemMarks().bookmarks).toHaveLength(1);
  });
});
