// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { hintBox, insertSystem, removeSystem } from './boxes';
import { PAGE, hintBoxCases, insertMarksCases, insertSystemCases, removeSystemBoxCases } from './fixtures/boxes.cases';
import { flattenSystems } from './junctions';
import { applyMarkChange, markChange } from './mark-change';
import { insertMarksOfSystem } from './marks';
import { frozen } from '../../testing/deep-freeze';
import { caseTitle, expectCloseDeep } from '../../testing/expect-close-deep';

describe('insertSystem', () => {
  for (const c of insertSystemCases) {
    it(caseTitle(c, 'ORG-036'), () => {
      expect(insertSystem(PAGE, frozen(c.boxes), frozen(c.rect))).toStrictEqual(c.expected);
    });
  }
});

describe('removeSystem', () => {
  for (const c of removeSystemBoxCases) {
    it(caseTitle(c, 'ORG-039'), () => {
      expect(removeSystem(frozen(c.boxes), c.system)).toStrictEqual(c.expected);
    });
  }
});

describe('hintBox', () => {
  for (const c of hintBoxCases) {
    it(caseTitle(c, 'ORG-037'), () => {
      expectCloseDeep(hintBox(frozen(c.rect), frozen(c.components)), c.expected);
    });
  }
});

describe('insertMarksOfSystem', () => {
  for (const c of insertMarksCases) {
    it(caseTitle(c, 'ORG-036'), () => {
      expect(insertMarksOfSystem(frozen(c.marks), frozen(c.inserted))).toStrictEqual(c.expected);
    });

    it(`ORG-036 ${c.id}: undoing the mark change restores the marks`, () => {
      const after = insertMarksOfSystem(c.marks, c.inserted);
      const change = markChange(c.marks, after);
      expect(change === null ? after : applyMarkChange(after, change, 'undo')).toStrictEqual(c.marks);
    });
  }
});

describe('system numbers after an edit', () => {
  const box = (y: number) => ({ x: 50, y, width: 500, height: 80 });
  const first = { pageIndex: 0, ...PAGE, systems: [box(100), box(300)] };
  const second = { pageIndex: 1, ...PAGE, systems: [box(100)] };
  const numbered = (systems: readonly ReturnType<typeof box>[]) =>
    flattenSystems([{ ...first, systems }, second]).map(({ index, pageIndex, box: { y } }) => [index, pageIndex, y]);

  it('ORG-036 an inserted system shifts the global numbers behind it', () => {
    const inserted = insertSystem(PAGE, first.systems, box(200));
    expect(numbered(inserted?.boxes ?? [])).toEqual([[1, 0, 100], [2, 0, 200], [3, 0, 300], [4, 1, 100]]);
  });

  it('ORG-039 a removed system closes the gap in the global numbers', () => {
    expect(numbered(removeSystem(first.systems, 1) ?? [])).toEqual([[1, 0, 300], [2, 1, 100]]);
  });
});
