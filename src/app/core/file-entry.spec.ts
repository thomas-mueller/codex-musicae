// @vitest-environment node
import { adjacentFile, fileMarkers, moveItem } from './file-entry';
import { adjacentFileCases, fileMarkerCases } from './fixtures/file-entry.cases';

describe('fileMarkers', () => {
  for (const c of fileMarkerCases) {
    it(`${c.req} ${c.id}: [${c.expected.join(', ')}]`, () => {
      expect(fileMarkers(c.flags)).toEqual(c.expected);
    });
  }
});

describe('adjacentFile', () => {
  for (const c of adjacentFileCases) {
    it(`${c.req} ${c.id}: [${c.ids.join(', ')}] from ${c.active} by ${c.step} -> ${c.expected}`, () => {
      expect(adjacentFile(c.ids, c.active, c.step)).toBe(c.expected);
    });
  }
});

describe('moveItem', () => {
  it('FIL-053 moves an item up or down, keeps it inside the list and ignores an unknown one', () => {
    const list = ['a', 'b', 'c', 'd'];
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(list, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(list, 1, 9)).toEqual(['a', 'c', 'd', 'b']);
    expect(moveItem(list, 1, -9)).toEqual(['b', 'a', 'c', 'd']);
    expect(moveItem(list, -1, 2)).toEqual(list);
    expect(list).toEqual(['a', 'b', 'c', 'd']);
  });
});
