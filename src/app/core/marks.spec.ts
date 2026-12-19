// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { addMarkCases, defaultPassCases, removeSystemCases, rerunPageCases } from './fixtures/marks.cases';
import { addMark, bookmarkTicks, defaultPass, EMPTY_SYSTEM_MARKS, printIndex, refAt, removeMarksOfSystem, rerunPage } from './marks';
import type { SystemMarks } from './marks';
import { frozen } from '../../testing/deep-freeze';
import { caseTitle } from '../../testing/expect-close-deep';

// `toStrictEqual`: an absent `text` or `ref` is not the same as the key with `undefined`.
describe('addMark', () => {
  for (const c of addMarkCases) {
    it(caseTitle(c, 'MRK-001'), () => {
      expect(addMark(frozen(c.marks), frozen(c.mark), frozen(c.counts))).toStrictEqual(c.expected);
    });
  }
});

describe('defaultPass', () => {
  for (const c of defaultPassCases) {
    it(caseTitle(c, 'MRK-008'), () => {
      expect(defaultPass(frozen(c.marks), c.from)).toBe(c.expected);
    });
  }
});

describe('removeMarksOfSystem', () => {
  for (const c of removeSystemCases) {
    it(caseTitle(c, 'MRK-013'), () => {
      expect(removeMarksOfSystem(frozen(c.marks), frozen(c.deleted))).toStrictEqual(c.expected);
    });
  }
});

describe('rerunPage', () => {
  for (const c of rerunPageCases) {
    it(caseTitle(c, 'MRK-014'), () => {
      expect(rerunPage(frozen(c.marks), c.pageIndex, c.oldCount, c.newCount)).toStrictEqual(c.expected);
    });
  }
});

describe('refAt', () => {
  const counts = [3, 0, 2];

  it('MRK-001 is the inverse of printIndex across a page without systems', () => {
    expect([1, 3, 4, 5].map((k) => refAt(k, counts))).toEqual([
      { pageIndex: 0, system: 1 }, { pageIndex: 0, system: 3 }, { pageIndex: 2, system: 1 }, { pageIndex: 2, system: 2 },
    ]);
    for (let k = 1; k <= 5; k++) {
      const ref = refAt(k, counts);
      expect(ref === null ? null : printIndex(ref, counts)).toBe(k);
    }
  });

  it('MRK-001 has no system outside 1..N or for a fraction', () => {
    expect([0, 6, -1, 1.5].map((k) => refAt(k, counts))).toEqual([null, null, null, null]);
  });
});

describe('bookmarkTicks', () => {
  const marks = (...pages: number[]): SystemMarks => ({
    ...EMPTY_SYSTEM_MARKS,
    bookmarks: pages.map((pageIndex, index) => ({ id: index + 1, at: { pageIndex, system: 1 } })),
  });

  it('ORG-068 no bookmark, no tick', () => {
    expect(bookmarkTicks(EMPTY_SYSTEM_MARKS, 5, 1)).toEqual([]);
  });

  it('ORG-068 a tick lies at the page position on the slider: 0 at the first page, 1 at the last, in page order', () => {
    expect(bookmarkTicks(marks(4, 0, 2), 5, 1)).toEqual([
      { pageIndex: 0, at: 0, colorIndex: 0, text: '' },
      { pageIndex: 2, at: 0.5, colorIndex: 0, text: '' },
      { pageIndex: 4, at: 1, colorIndex: 0, text: '' },
    ]);
  });

  it('ORG-068 a page of several bookmarks has one tick, in the color of its first bookmark; the colors cycle', () => {
    expect(bookmarkTicks(marks(1, 1, 3), 4, 2)).toEqual([
      { pageIndex: 1, at: 1 / 3, colorIndex: 0, text: '' },
      { pageIndex: 3, at: 1, colorIndex: 0, text: '' },
    ]);
    expect(bookmarkTicks(marks(0, 1, 2), 3, 2).map((tick) => tick.colorIndex)).toEqual([0, 1, 0]);
  });

  it('ORG-068 a tick carries the text of its bookmark, for the tooltip', () => {
    const withText: SystemMarks = { ...EMPTY_SYSTEM_MARKS, bookmarks: [{ id: 1, at: { pageIndex: 0, system: 1 }, text: 'Trio' }] };
    expect(bookmarkTicks(withText, 2, 1).map((tick) => tick.text)).toEqual(['Trio']);
  });

  it('ORG-068 a single page puts its tick at the start, and a bookmark beyond the pages has none', () => {
    expect(bookmarkTicks(marks(0), 1, 1)).toEqual([{ pageIndex: 0, at: 0, colorIndex: 0, text: '' }]);
    expect(bookmarkTicks(marks(7), 3, 1)).toEqual([]);
  });
});
