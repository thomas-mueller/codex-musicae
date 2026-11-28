import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { EMPTY_SYSTEM_MARKS, parseMetadata, serializeMetadata } from '../core';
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
import { UiStore } from './ui.store';

const PAGES = 2;
const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 800;
const TOP: Rect = { x: 50, y: 100, width: 500, height: 60 };
const LOW: Rect = { x: 50, y: 300, width: 500, height: 60 };
const DEFAULTS = TUNABLES.detection.defaultParams;
const OTHER = { ...DEFAULTS, dpi: 200 };

const until = async (condition: () => boolean): Promise<void> => {
  for (let i = 0; i < 400 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
};

/** The engine finds `found()` on every page it is asked for: those boxes, or a failure. */
async function setup() {
  let found: readonly Rect[] | 'fail' = [TOP];
  let scale = 1;
  let gate: Promise<void> | null = null;
  const renderer = fakeRenderer('invalid', PAGES);
  const engine = {
    extractComponents: vi.fn(async (bitmap: ImageBitmap) => {
      const { width, height } = bitmap;
      bitmap.close();
      const now = found;
      await gate;
      if (now === 'fail') {
        return err('unknown' as const);
      }
      const components = now.map((r) => ({
        rect: { x: r.x * scale, y: r.y * scale, width: r.width * scale, height: r.height * scale },
        area: Math.round(r.width * r.height * scale * scale),
      }));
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
  const doc = new DocumentStore('t1', renderer);
  await doc.load(new Uint8Array([1]));
  const rendered: number[] = [];
  renderer.handles[0]!.renderRegion.mockImplementation((req) => {
    scale = req.scale;
    rendered.push(req.pageIndex);
    return Promise.resolve(ok(fakeBitmap(req.region.width * req.scale, req.region.height * req.scale)));
  });
  const changes: string[] = [];
  doc.changes.subscribe((change) => changes.push(change.type));
  service.start(doc);
  await until(() => doc.detectionComplete());
  const finish = () => until(() => doc.candidate() === null);
  const rerunPage = async (pageIndex: number, boxes: readonly Rect[] | 'fail', params = OTHER) => {
    found = boxes;
    service.rerunPage(doc, pageIndex, params);
    await finish();
  };
  const rerunAll = async (boxes: readonly Rect[], params = OTHER) => {
    found = boxes;
    service.redetect(doc, params);
    await finish();
  };
  const hold = (): (() => void) => {
    let release!: () => void;
    gate = new Promise<void>((resolve) => (release = resolve));
    return () => {
      gate = null;
      release();
    };
  };
  const counts = () => doc.detection.pages().map((page) => page?.systems.length ?? 0);
  return { service, doc, rendered, changes, rerunPage, rerunAll, finish, hold, counts, find: (boxes: readonly Rect[]) => (found = boxes) };
}

const bookmarkOn = (doc: DocumentStore, pageIndex: number) => doc.addMark({ kind: 'bookmark', at: { pageIndex, system: 1 } });
const bookmarkPages = (doc: DocumentStore) => doc.systemMarks().bookmarks.map((mark) => mark.at.pageIndex);

describe('Detection of a new document', () => {
  it('DET-001 DET-032 runs with the default parameters', async () => {
    const { doc } = await setup();
    expect(doc.detection.params()).toEqual(DEFAULTS);
    expect(doc.detection.ownParams(0)).toBeNull();
  });
});

describe('Rerun of one page', () => {
  it('DET-026 replaces the systems and boxes of that page only', async () => {
    const { doc, rendered, rerunPage, counts } = await setup();
    const other = doc.detection.pages()[0];
    const otherBoxes = doc.detection.componentBoxes(0);
    rendered.length = 0;
    await rerunPage(1, [TOP, LOW]);
    expect(rendered).toEqual([1]);
    expect(counts()).toEqual([1, 2]);
    expect(doc.detection.pages()[0]).toBe(other);
    expect(doc.detection.componentBoxes(0)).toBe(otherBoxes);
    expect(doc.detection.componentCount(1)).toBe(2);
  });

  it('DET-026 SAV-019 the file keeps its set and the page gets its own; a set equal to the file set is none', async () => {
    const { doc, rerunPage } = await setup();
    await rerunPage(1, [TOP]);
    expect(doc.detection.params()).toEqual(DEFAULTS);
    expect([doc.detection.ownParams(0), doc.detection.ownParams(1)]).toEqual([null, OTHER]);
    expect(doc.detection.paramsOfPage(1)).toEqual(OTHER);
    await rerunPage(1, [TOP], { ...DEFAULTS });
    expect(doc.detection.ownParams(1)).toBeNull();
  });

  it('DET-015 the old results stay until the page is done', async () => {
    const { service, doc, hold, find, finish, counts } = await setup();
    const release = hold();
    find([TOP, LOW]);
    service.rerunPage(doc, 0, OTHER);
    await until(() => doc.candidate()!.states().includes('running'));
    expect(counts()).toEqual([1, 1]);
    expect(doc.detectionFinished()).toBe(false);
    expect(doc.detectionProgress()).toEqual({ done: PAGES - 1, total: PAGES });
    release();
    await finish();
    expect(counts()).toEqual([2, 1]);
  });

  it('MRK-014 DET-026 an unchanged system count keeps the marks of the page', async () => {
    const { doc, rerunPage } = await setup();
    bookmarkOn(doc, 0);
    bookmarkOn(doc, 1);
    await rerunPage(1, [LOW]);
    expect(bookmarkPages(doc)).toEqual([0, 1]);
  });

  it('MRK-014 DET-026 another system count deletes the marks of that page only', async () => {
    const { doc, rerunPage } = await setup();
    bookmarkOn(doc, 0);
    bookmarkOn(doc, 1);
    await rerunPage(1, [TOP, LOW]);
    expect(bookmarkPages(doc)).toEqual([0]);
  });

  it('DET-026 ANN-015 one undo step brings back systems, boxes, marks and the page set; redo repeats it; both are changes', async () => {
    const { doc, rerunPage, counts, changes } = await setup();
    bookmarkOn(doc, 1);
    const boxes = doc.detection.componentBoxes(1);
    const steps = doc.edits.organization.history().undo.length;
    changes.length = 0;
    await rerunPage(1, [TOP, LOW]);
    expect(doc.edits.organization.history().undo).toHaveLength(steps + 1);
    expect(changes).toEqual(['change']);
    doc.edits.organization.undo();
    expect(counts()).toEqual([1, 1]);
    expect(doc.detection.componentBoxes(1)).toBe(boxes);
    expect(doc.detection.ownParams(1)).toBeNull();
    expect(bookmarkPages(doc)).toEqual([1]);
    doc.edits.organization.redo();
    expect(counts()).toEqual([1, 2]);
    expect(doc.detection.ownParams(1)).toEqual(OTHER);
    expect(bookmarkPages(doc)).toEqual([]);
    expect(changes).toEqual(['change', 'change', 'change']);
  });

  it('ANN-015 the older steps on the page stay and are undone after the rerun', async () => {
    const { doc, rerunPage } = await setup();
    bookmarkOn(doc, 1);
    await rerunPage(1, [TOP, LOW]);
    expect(doc.edits.organization.history().undo).toHaveLength(2);
    doc.edits.organization.undo();
    doc.edits.organization.undo();
    expect(bookmarkPages(doc)).toEqual([]);
    doc.edits.organization.redo();
    expect(bookmarkPages(doc)).toEqual([1]);
  });

  it('DET-026 DET-018 a page that fails keeps its results, records no step and is reported', async () => {
    const { doc, rerunPage, counts } = await setup();
    bookmarkOn(doc, 1);
    await rerunPage(1, 'fail');
    expect(counts()).toEqual([1, 1]);
    expect(doc.detection.states()).toEqual(['done', 'done']);
    expect(doc.edits.organization.history().undo).toHaveLength(1);
    expect(doc.lastRejected()).not.toBeNull();
  });

  it('DET-026 a completed rerun of the file on screen drops the selection', async () => {
    const { doc, rerunPage } = await setup();
    const ui = TestBed.inject(UiStore);
    ui.select({ kind: 'junction', junction: 1 });
    doc.shown = true;
    await rerunPage(0, [TOP]);
    expect(ui.selection()).toBeNull();
  });

  it('MRK-014 SAV-016 V1 marks that wait are not deleted; they are migrated against the new results', async () => {
    const { doc, rerunPage } = await setup();
    doc.hydrateFromMetadata(
      { schemaVersion: 3, appVersion: 'v', pageCount: PAGES, detection: null, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {} },
      { jumps: [], breaks: [], stops: [1], nextJumpId: 1 }, // between the first and the second system
    );
    doc.detection.finish(0, 'done', { pageIndex: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems: [] });
    doc.detection.finish(1, 'done', { pageIndex: 1, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems: [] });
    expect(doc.marksPending()).toBe(true);
    await rerunPage(0, [TOP, LOW]);
    expect(doc.systemMarks().stops).toEqual([{ at: { pageIndex: 0, system: 1 } }]);
    // the step changed no mark: undo makes the V1 marks wait again and redo brings them back
    doc.edits.organization.undo();
    expect(doc.marksPending()).toBe(true);
    doc.edits.organization.redo();
    expect(doc.systemMarks().stops).toEqual([{ at: { pageIndex: 0, system: 1 } }]);
  });

  it('SAV-004 a save during a page rerun holds the current results', async () => {
    const { service, doc, hold, finish } = await setup();
    const before = doc.buildMetadata('v').detection;
    const release = hold();
    service.rerunPage(doc, 0, OTHER);
    expect(doc.buildMetadata('v').detection).toEqual(before);
    release();
    await finish();
  });

  it('SAV-019 DET-023 the page set is saved and restored with the file', async () => {
    const { doc, rerunPage } = await setup();
    await rerunPage(1, [TOP, LOW]);
    const parsed = parseMetadata(serializeMetadata(doc.buildMetadata('v')), 20000);
    expect(parsed.kind).toBe('ok');
    if (parsed.kind !== 'ok') {
      return;
    }
    const reopened = new DocumentStore('t2', fakeRenderer('invalid', PAGES));
    await reopened.load(new Uint8Array([1]));
    reopened.hydrateFromMetadata(parsed.value);
    expect(reopened.detection.params()).toEqual(DEFAULTS);
    expect([reopened.detection.paramsOfPage(0), reopened.detection.paramsOfPage(1)]).toEqual([DEFAULTS, OTHER]);
  });

  it('DET-029 a page rerun is not started while a run is going on', async () => {
    const { service, doc, hold, finish } = await setup();
    const release = hold();
    service.redetect(doc, OTHER);
    const running = doc.candidate();
    service.rerunPage(doc, 0, OTHER);
    expect(doc.candidate()).toBe(running);
    release();
    await finish();
  });
});

describe('Rerun of all pages after page reruns', () => {
  it('SAV-019 DET-026 clears the page sets and drops the page steps, also with unchanged counts', async () => {
    const { doc, rerunPage, rerunAll } = await setup();
    bookmarkOn(doc, 0);
    await rerunPage(1, [LOW]);
    await rerunAll([TOP], { ...DEFAULTS, dpi: 300 });
    expect(doc.detection.ownParams(1)).toBeNull();
    expect(doc.detection.params()).toEqual({ ...DEFAULTS, dpi: 300 });
    expect(doc.edits.organization.history().undo.map((step) => step.replaces)).toEqual([undefined]);
  });

  it('ANN-015 steps that could only be reached through a dropped page step go with it', async () => {
    const { doc, rerunPage, rerunAll } = await setup();
    bookmarkOn(doc, 0);
    bookmarkOn(doc, 1);
    await rerunPage(1, [TOP, LOW]);
    await rerunAll([TOP, LOW], DEFAULTS);
    // page 0 changed its count in this run; page 1 changed it in the dropped page rerun
    expect(doc.edits.organization.history().undo).toEqual([]);
  });
});

describe('The choice of the detection tool', () => {
  it('DET-025 a rerun takes the change made in the popup, once', async () => {
    const { service, doc, finish } = await setup();
    doc.paramsEdit.set({ pageIndex: 0, params: OTHER });
    service.rerun(doc, 'all', 0);
    expect(doc.paramsEdit()).toBeNull();
    await finish();
    expect(doc.detection.params()).toEqual(OTHER);
  });

  it('DET-025 without a change a page is rerun with its own set and all pages with the file set', async () => {
    const { service, doc, rerunPage, finish } = await setup();
    await rerunPage(1, [TOP]);
    service.rerun(doc, 'page', 1);
    await finish();
    expect(doc.detection.ownParams(1)).toEqual(OTHER);
    service.rerun(doc, 'all', 1);
    await finish();
    expect(doc.detection.params()).toEqual(DEFAULTS);
    expect(doc.detection.ownParams(1)).toBeNull();
  });

  it('DET-029 during a run the choice does nothing and keeps the change', async () => {
    const { service, doc, hold, finish } = await setup();
    const release = hold();
    service.redetect(doc, OTHER);
    const running = doc.candidate();
    doc.paramsEdit.set({ pageIndex: 0, params: OTHER });
    service.rerun(doc, 'all', 0);
    expect(doc.candidate()).toBe(running);
    expect(doc.paramsEdit()).not.toBeNull();
    release();
    await finish();
  });
});
