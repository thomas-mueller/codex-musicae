// @vitest-environment node
import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TUNABLES } from '../../config/tunables';
import { synComposition } from './fixtures/annotation.cases';
import { PAGE_ROTATIONS } from './geometry';
import { parsePath, placeStamps, stampBoxSize, stampCenterOfRect, stampRect, usedStamp } from './stamp-note';
import type { StampNote, StampShape } from './stamp-note';

const SHAPE: StampShape = { box: [0, -0.1, 1, 0.4], path: 'M0 0L1 0Z' };
const note = (patch: Partial<StampNote> = {}): StampNote => ({
  id: 's', pageIndex: 0, at: { x: 100, y: 700 }, symbol: 'p', sizePt: 20, color: '#000000', rotate: 0, ...patch,
});

describe('stamps', () => {
  it('ANN-048 an outline is read as move, line, curve and close with their numbers', () => {
    expect(parsePath('M0.1 -0.2L1 0C1 2 3 4 5 6Z')).toEqual([
      { op: 'M', values: [0.1, -0.2] }, { op: 'L', values: [1, 0] }, { op: 'C', values: [1, 2, 3, 4, 5, 6] }, { op: 'Z', values: [] },
    ]);
  });

  it('ANN-048 ANN-049 every listed symbol has one shape with a box, outlines of commands the app knows', () => {
    const ids = TUNABLES.stamps.symbols.map((symbol) => symbol.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      const shape = STAMP_SHAPES[id]!;
      const [left, bottom, right, top] = shape.box;
      expect(right, id).toBeGreaterThan(left);
      expect(top, id).toBeGreaterThan(bottom);
      if ('path' in shape) {
        expect(parsePath(shape.path).length, id).toBeGreaterThan(1);
        expect(shape.path, id).toMatch(/^M[-MLCZ0-9. ]+Z$/);
      }
    }
    expect(TUNABLES.stamps.initial.every((id) => ids.includes(id))).toBe(true);
    expect(TUNABLES.stamps.initial).toHaveLength(TUNABLES.stamps.recentCount);
  });

  it.each(PAGE_ROTATIONS)('SAV-018 on a page turned by %s the box is around the middle, and the middle is found again', (rotate) => {
    const rect = stampRect(note({ rotate }), SHAPE);
    const { width, height } = stampBoxSize(SHAPE, 20);
    const turned = rotate === 90 || rotate === 270;
    expect(rect[2] - rect[0]).toBeCloseTo(turned ? height : width, 9);
    expect(rect[3] - rect[1]).toBeCloseTo(turned ? width : height, 9);
    expect(stampCenterOfRect(rect)).toEqual({ x: 100, y: 700 });
  });

  it('ANN-012 a stamp is placed with the middle of its box on its place; an unknown symbol is not placed', () => {
    const display = { view: [0, 0, 600, 800], rotate: 0 } as const;
    const [first] = synComposition.contents;
    const inside = note({ pageIndex: first!.pageIndex, at: { x: first!.source.x + 20, y: 800 - first!.source.y - 20 } });
    const shapes = { p: SHAPE };
    const [placed] = placeStamps(synComposition, () => [inside], () => display, shapes);
    const size = stampBoxSize(SHAPE, 20);
    expect(placed!.origin.x + size.width / 2).toBeCloseTo(first!.dest.x + 20, 6);
    expect(placed!.origin.y + size.height / 2).toBeCloseTo(first!.dest.y + 20, 6);
    expect(placeStamps(synComposition, () => [{ ...inside, symbol: 'unknown' }], () => display, shapes)).toEqual([]);
  });

  it('ANN-047 the latest used stamp comes first, each once, at most the capacity', () => {
    expect(usedStamp(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
    expect(usedStamp(['a', 'b', 'c'], 'c', 3)).toEqual(['c', 'a', 'b']);
    expect(usedStamp(['a', 'b'], 'a', 3)).toEqual(['a', 'b']);
  });
});
