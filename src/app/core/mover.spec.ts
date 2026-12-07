// @vitest-environment node
import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TEXT_METRICS } from '../../config/text-metrics';
import type { InkStroke } from './annotation';
import { annotationAt, movedStroke, overlappedStamp } from './annotation-edit';
import { userToDisplay } from './geometry';
import type { PageBox } from './geometry';
import type { StampNote } from './stamp-note';

const DISPLAY: PageBox = { view: [0, 0, 600, 800], rotate: 0 };
const USER = { x: 20, y: 780 };

const stroke = (id: string, multiply = false): InkStroke => ({
  id, pageIndex: 0, points: [USER, { x: USER.x + 5, y: USER.y }], color: '#000000', widthPt: 2, opacity: 1, multiply,
});
const stamp = (id: string, x: number, symbol = 'p'): StampNote => ({
  id, pageIndex: 0, at: { x, y: 100 }, symbol, sizePt: 20, color: '#000000', rotate: 0,
});

describe('mover', () => {
  const at = (strokes: readonly InkStroke[], stamps: readonly StampNote[] = []) =>
    annotationAt(USER, 2, { texts: [], stamps, strokes, metrics: TEXT_METRICS, shapes: STAMP_SHAPES })?.note.id;

  it('ANN-052 takes the topmost: stamps, then pen strokes, then the highlighter, the newest of a kind', () => {
    expect(at([stroke('h', true), stroke('a'), stroke('b')], [{ ...stamp('s', 0), at: USER }])).toBe('s');
    expect(at([stroke('a'), stroke('h', true), stroke('b')])).toBe('b');
    expect(at([stroke('h1', true), stroke('h2', true)])).toBe('h2');
    expect(at([])).toBeUndefined();
  });

  it('ANN-052 a moved stroke looks as far moved as it was dragged, on the page it was dropped on, with a new id', () => {
    const to = { pageIndex: 1, box: { view: [0, 0, 600, 800], rotate: 90 } as PageBox };
    const original = stroke('a');
    const delta = { x: 30, y: 310 };
    const moved = movedStroke(original, 'n', DISPLAY, to, delta);
    expect([moved.id, moved.pageIndex, moved.widthPt, moved.color]).toEqual(['n', 1, 2, '#000000']);
    original.points.forEach((point, i) => {
      const before = userToDisplay(point, DISPLAY);
      const after = userToDisplay(moved.points[i]!, to.box);
      expect([after.x, after.y]).toEqual([expect.closeTo(before.x + delta.x, 6), expect.closeTo(before.y + delta.y, 6)]);
    });
  });

  it('ANN-054 finds the newest stamp whose box the one to be placed would overlap; apart or unknown is none', () => {
    const stamps = [stamp('a', 100), stamp('b', 104)];
    expect(overlappedStamp(stamp('new', 106), stamps, STAMP_SHAPES)?.id).toBe('b');
    expect(overlappedStamp(stamp('new', 160), stamps, STAMP_SHAPES)).toBeUndefined();
    expect(overlappedStamp(stamp('new', 100, 'unknown'), stamps, STAMP_SHAPES)).toBeUndefined();
  });
});
