import { TUNABLES } from '../../config/tunables';
import { generatePlayingOrderCases, systemNumbersCases, forcedBreaksCases } from '../core/fixtures/playing-order.cases';
import type { PlayingOrderInput } from '../core';
import { DocumentStore } from './document.store';
import { fakeRenderer } from './testing/fake-renderer';
import { addJump, removeJump, toggleBreak, toggleStop, updateJump } from '../../testing/junction-edits';

describe('DocumentStore', () => {
  it('FIL-005 starts loading and becomes ready with page infos', async () => {
    const renderer = fakeRenderer();
    const doc = new DocumentStore('t1', renderer);
    expect(doc.status()).toBe('loading');
    await doc.load(new Uint8Array([1]));
    expect(doc.status()).toBe('ready');
    expect(doc.pageInfos().map((p) => p.pageIndex)).toEqual([0, 1]);
    expect(doc.handle()).toBe(renderer.handles[0]);
  });

  for (const code of ['invalid', 'encrypted', 'empty'] as const) {
    it(`FIL-009 ${code} document ends in error state with its code`, async () => {
      const doc = new DocumentStore('t1', fakeRenderer(code));
      await doc.load(new Uint8Array([0]));
      expect(doc.status()).toBe('error');
      expect(doc.errorCode()).toBe(code);
      expect(doc.handle()).toBeNull();
    });
  }

  it('FIL-009 dispose destroys the handle once', async () => {
    const renderer = fakeRenderer();
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    await doc.dispose();
    await doc.dispose();
    expect(renderer.handles[0]?.destroy).toHaveBeenCalledTimes(1);
    expect(doc.handle()).toBeNull();
  });

  it('ORG-006 zoom and scroll default to fit-width at the top and are kept per document', () => {
    const a = new DocumentStore('a', fakeRenderer());
    const b = new DocumentStore('b', fakeRenderer());
    expect(a.orgZoom()).toBe(1);
    expect(a.orgScroll()).toEqual({ x: 0, y: 0 });
    a.orgZoom.set(2);
    a.orgScroll.set({ x: 5, y: 700 });
    expect(b.orgZoom()).toBe(1);
    expect(b.orgScroll()).toEqual({ x: 0, y: 0 });
    expect(a.orgScroll()).toEqual({ x: 5, y: 700 });
  });

  describe('marks (M11 S1)', () => {
    /** A document whose detection holds `n` systems, one per page strip of height 100 on a single page. */
    function docWithSystems(n: number): DocumentStore {
      const doc = new DocumentStore('m', fakeRenderer());
      doc.detection.reset(1);
      const systems = Array.from({ length: n }, (_, i) => ({ x: 0, y: i * 100 + 10, width: 100, height: 80 }));
      doc.detection.finish(0, 'done', { pageIndex: 0, width: 100, height: n * 100, systems });
      return doc;
    }

    it('MRK-002 starts empty and accepts several jumps with the same origin and pass', () => {
      const doc = docWithSystems(4);
      expect(doc.positionInput()).toEqual({ jumps: [], breaks: [], stops: [] });
      expect(addJump(doc, { origin: 2, target: 0, pass: 1 })).toBe(1);
      expect(addJump(doc, { origin: 2, target: 3, pass: 1 })).toBe(2);
      expect(doc.positionInput().jumps.map((j) => j.id)).toEqual([1, 2]);
      expect(doc.lastRejected()).toBeNull();
    });

    it('MRK-047 deleting is immediate and ids are not reused', () => {
      const doc = docWithSystems(4);
      addJump(doc, { origin: 2, target: 0, pass: 1 });
      toggleBreak(doc, 2);
      removeJump(doc, 1);
      toggleBreak(doc, 2);
      expect(doc.positionInput().jumps).toEqual([]);
      expect(doc.positionInput().breaks).toEqual([]);
      expect(addJump(doc, { origin: 1, target: 3, pass: 1 })).toBe(2);
      removeJump(doc, 2);
      expect(doc.positionInput().jumps).toEqual([]);
      expect(doc.systemMarks().nextJumpId).toBe(3);
    });

    it('MRK-002 invalid edits leave the marks unchanged and set lastRejected', () => {
      const doc = docWithSystems(4);
      addJump(doc, { origin: 2, target: 0, pass: 1 });
      const before = doc.positionInput();
      expect(addJump(doc, { origin: 2, target: 2, pass: 1 })).toBeNull();
      const first = doc.lastRejected();
      expect(first).not.toBeNull();
      updateJump(doc, 1, { pass: 0 });
      updateJump(doc, 99, { pass: 2 });
      toggleBreak(doc, 0);
      toggleStop(doc, 4);
      expect(doc.positionInput()).toBe(before);
      expect(doc.lastRejected()).not.toBe(first);
      doc.clearRejected();
      expect(doc.lastRejected()).toBeNull();
    });

    it('MRK-002 valid toggles and updates change the marks', () => {
      const doc = docWithSystems(4);
      addJump(doc, { origin: 2, target: 0, pass: 1 });
      updateJump(doc, 1, { pass: 2 });
      toggleBreak(doc, 3);
      toggleBreak(doc, 1);
      toggleStop(doc, 2);
      expect(doc.positionInput()).toEqual({
        jumps: [{ origin: 2, target: 0, pass: 2, id: 1 }], breaks: [1, 3], stops: [2],
      });
      expect(doc.lastRejected()).toBeNull();
    });

    // A jump from junction 0 or to junction N has no form on systems (PLY-016, DEC-153): the chips cannot create one. Such
    // cases are covered as V1 data by the migration cases of `core/migrate-v1`.
    const hasSystemForm = ({ input }: { input: PlayingOrderInput }): boolean =>
      input.jumps.every((j) => j.origin > 0 && j.target < input.systemCount);

    const edgeJumps = [...generatePlayingOrderCases, ...systemNumbersCases].flatMap(({ id, input }) =>
      input.jumps.filter((jump) => !hasSystemForm({ input: { ...input, jumps: [jump] } })).map((jump) => ({ id, jump, input })),
    );
    for (const { id, jump, input } of edgeJumps) {
      it(`PLY-016 ${id}: the jump ${jump.origin} -> ${jump.target} of ${input.systemCount} systems is rejected`, () => {
        const doc = docWithSystems(input.systemCount);
        expect(addJump(doc, jump)).toBeNull();
        expect(doc.lastRejected()).not.toBeNull();
        expect(doc.positionInput()).toEqual({ jumps: [], breaks: [], stops: [] });
      });
    }

    // The store uses the tunable cap, so fixtures with a smaller cap are covered by the core spec only.
    for (const c of generatePlayingOrderCases.filter((f) => f.input.maxLength === TUNABLES.playingOrder.maxLength && hasSystemForm(f))) {
      it(`PLY-015 ${c.id}: playingOrder from marks equal to the fixture input`, () => {
        const doc = docWithSystems(c.input.systemCount);
        c.input.jumps.forEach((j) => expect(addJump(doc, j)).not.toBeNull());
        c.input.stops.forEach((j) => toggleStop(doc, j));
        expect(doc.playingOrder().entries).toEqual(c.expected.entries);
      });
    }

    for (const c of systemNumbersCases.filter(hasSystemForm)) {
      it(`PLY-010 ${c.id}: numbers from marks equal to the fixture input`, () => {
        const doc = docWithSystems(c.input.systemCount);
        c.input.jumps.forEach((j) => addJump(doc, j));
        c.input.stops.forEach((j) => toggleStop(doc, j));
        expect(doc.numbers()).toEqual(c.expected);
      });
    }

    for (const c of forcedBreaksCases) {
      it(`PLY-011 ${c.id}: forcedBreakAfter from marks equal to the fixture input`, () => {
        const doc = docWithSystems(c.input.systemCount);
        c.input.jumps.forEach((j) => addJump(doc, j));
        c.input.stops.forEach((j) => toggleStop(doc, j));
        c.breaks.forEach((j) => toggleBreak(doc, j));
        expect(doc.forcedBreakAfter()).toEqual(c.expected);
      });
    }
  });
});
