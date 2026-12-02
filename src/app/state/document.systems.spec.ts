import { EMPTY_SYSTEM_MARKS } from '../core';
import type { PageState } from '../core';
import { DetectionRun } from './detection-run';
import { DocumentStore } from './document.store';
import { fakeRenderer } from './testing/fake-renderer';

const PAGES = 3;
const SIZE = { width: 600, height: 800 }; // the fake renderer's page size
const box = (y: number) => ({ x: 40, y, width: 500, height: 100 });
const at = (pageIndex: number, system: number) => ({ pageIndex, system });

/** Page 0 has systems at y 100 and 400, page 1 failed, page 2 has one system; `last` is the state of page 2. */
async function doc(last: PageState = 'done'): Promise<DocumentStore> {
  const store = new DocumentStore('t1', fakeRenderer('invalid', PAGES));
  await store.load(new Uint8Array([1]));
  store.detection.reset(PAGES);
  store.detection.finish(0, 'done', { pageIndex: 0, ...SIZE, systems: [box(100), box(400)] });
  store.detection.finish(1, 'failed', null);
  if (last === 'done') {
    store.detection.finish(2, 'done', { pageIndex: 2, ...SIZE, systems: [box(100)] });
  } else if (last === 'skipped') {
    store.detection.finish(2, 'skipped', null);
  }
  return store;
}

const tops = (store: DocumentStore) => store.systems().map((s) => [s.pageIndex, s.box.y]);

describe('Editing systems by hand', () => {
  it('ORG-036 ANN-014 an inserted system takes its place, moves the marks behind it and is one undoable step', async () => {
    const store = await doc();
    store.addMark({ kind: 'bookmark', at: at(0, 2) });
    const marks = store.systemMarks();
    const changes: string[] = [];
    store.changes.subscribe((change) => changes.push(change.type));
    expect(store.insertSystem(0, box(250))).toBe(true);
    expect(tops(store)).toEqual([[0, 100], [0, 250], [0, 400], [2, 100]]);
    expect(store.systemMarks().bookmarks[0]!.at).toEqual(at(0, 3));
    expect(changes).toEqual(['change']);
    store.edits.organization.undo();
    expect(tops(store)).toEqual([[0, 100], [0, 400], [2, 100]]);
    expect(store.systemMarks()).toStrictEqual(marks);
    store.edits.organization.redo();
    expect(store.systems()).toHaveLength(4);
    expect(store.systemMarks().bookmarks[0]!.at).toEqual(at(0, 3));
  });

  it('ORG-039 ANN-017 a deleted system returns with its marks on undo', async () => {
    const store = await doc();
    store.addMark({ kind: 'start', at: at(0, 1) });
    const marks = store.systemMarks();
    expect(store.deleteSystem(at(0, 1))).toBe(true);
    expect(tops(store)).toEqual([[0, 400], [2, 100]]);
    expect(store.systemMarks().start).toBeNull();
    store.edits.organization.undo();
    expect(tops(store)).toEqual([[0, 100], [0, 400], [2, 100]]);
    expect(store.systemMarks()).toStrictEqual(marks);
  });

  it('ORG-040 a failed or skipped page can be drawn on and counts as detected; undo brings its state back', async () => {
    const store = await doc('skipped');
    for (const pageIndex of [1, 2]) {
      expect(store.insertSystem(pageIndex, box(200))).toBe(true);
    }
    expect(store.detection.states()).toEqual(['done', 'done', 'done']);
    expect(store.detection.pages()[1]).toEqual({ pageIndex: 1, ...SIZE, systems: [box(200)] });
    store.edits.organization.undo();
    store.edits.organization.undo();
    expect(store.detection.states()).toEqual(['done', 'failed', 'skipped']);
    expect(store.detection.pages()[1]).toBeNull();
  });

  it('ORG-040 pending pages, pages being rerun and pages while V1 marks wait are refused without a step', async () => {
    const store = await doc('pending');
    expect(store.insertSystem(2, box(200))).toBe(false);
    const candidate = new DetectionRun();
    candidate.seedForPage(store.detection, 0);
    store.candidate.set(candidate);
    expect(store.deleteSystem(at(0, 1))).toBe(false);
    candidate.target = null;
    store.candidate.set(null);
    store.hydrateFromMetadata(
      { schemaVersion: 2, appVersion: 'v', pageCount: PAGES, detection: null, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {} },
      { jumps: [], breaks: [1], stops: [], nextJumpId: 1 },
    );
    expect(store.refinable(0)).toBe(false);
    expect(store.edits.organization.canUndo()).toBe(false);
  });

  it('ORG-036 ORG-039 an edit of a system that cannot be made changes nothing', async () => {
    const store = await doc();
    expect(store.insertSystem(0, { x: 700, y: 10, width: 50, height: 50 })).toBe(false);
    expect(store.deleteSystem(at(0, 3))).toBe(false);
    expect(store.edits.organization.canUndo()).toBe(false);
  });

  it('ANN-014 a rerun of all pages drops the steps that edited systems', async () => {
    const store = await doc();
    store.deleteSystem(at(0, 1));
    store.edits.invalidatePages(new Set());
    expect(store.edits.organization.canUndo()).toBe(false);
  });

  it('ORG-041 an edit flags its page; undo, redo and a rerun of the page follow', async () => {
    const store = await doc();
    const flags = () => [0, 1, 2].map((i) => store.detection.isEdited(i));
    expect(store.detection.hasEditedPages()).toBe(false);
    store.deleteSystem(at(0, 1));
    expect(flags()).toEqual([true, false, false]);
    store.edits.organization.undo();
    expect(store.detection.hasEditedPages()).toBe(false);
    store.edits.organization.redo();
    store.applyPageRerun(0, { state: 'done', page: { pageIndex: 0, ...SIZE, systems: [box(100)] }, boxes: null, extracted: 0, params: null });
    expect(store.detection.hasEditedPages()).toBe(false);
    store.edits.organization.undo();
    expect(flags()).toEqual([true, false, false]);
  });

  it('ORG-041 the flag is saved with the systems and restored when the file opens', async () => {
    const store = await doc();
    store.insertSystem(2, box(300));
    const saved = store.buildMetadata('v');
    expect(saved.detection!.pages.map((page) => page.edited ?? false)).toEqual([false, false, true]);
    const reopened = new DocumentStore('t2', fakeRenderer('invalid', PAGES));
    await reopened.load(new Uint8Array([1]));
    reopened.hydrateFromMetadata(saved);
    expect([0, 1, 2].map((i) => reopened.detection.isEdited(i))).toEqual([false, false, true]);
    expect(reopened.systems()).toHaveLength(4);
  });

  it('ORG-041 results taken over from a rerun of all pages are not flagged', async () => {
    const store = await doc();
    store.deleteSystem(at(0, 1));
    const candidate = new DetectionRun();
    candidate.reset(PAGES);
    store.detection.adopt(candidate);
    expect(store.detection.hasEditedPages()).toBe(false);
  });
});
