// @vitest-environment node
import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TEXT_METRICS } from '../../config/text-metrics';
import { applyEditAction, movedNote, NO_ANNOTATIONS, annotationAt, stampHit } from './annotation-edit';
import type { AnnotationSet } from './annotation-edit';
import { userToDisplay } from './geometry';
import type { PageBox } from './geometry';
import type { StampNote } from './stamp-note';
import type { TextNote } from './text-note';

const DISPLAY: PageBox = { view: [0, 0, 600, 800], rotate: 0 };
const USER = { x: 20, y: 780 };

const stamp = (id: string, patch: Partial<StampNote> = {}): StampNote => ({
  id, pageIndex: 0, at: USER, symbol: 'p', sizePt: 20, color: '#000000', rotate: 0, ...patch,
});
const text = (id: string, patch: Partial<TextNote> = {}): TextNote => ({
  id, pageIndex: 0, at: { x: USER.x - 5, y: USER.y + 5 }, text: 'dolce', sizePt: 14, color: '#000000', rotate: 0, ...patch,
});

describe('erasing and moving', () => {
  it('ANN-045 a stamp is hit on its box and as far beside it as the radius', () => {
    expect(stampHit(stamp('s'), STAMP_SHAPES, USER, 0)).toBe(true);
    const beside = { x: USER.x + 30, y: USER.y };
    expect(stampHit(stamp('s'), STAMP_SHAPES, beside, 0)).toBe(false);
    expect(stampHit(stamp('s'), STAMP_SHAPES, beside, 30)).toBe(true);
    expect(stampHit(stamp('s', { symbol: 'unknown' }), STAMP_SHAPES, USER, 100)).toBe(false);
  });

  it('ANN-052 the topmost under a point: stamps above texts, the newest of a kind; nothing elsewhere', () => {
    const at = (texts: readonly TextNote[], stamps: readonly StampNote[]) =>
      annotationAt(USER, 2, { texts, stamps, metrics: TEXT_METRICS, shapes: STAMP_SHAPES })?.note.id;
    expect(at([text('t1'), text('t2')], [stamp('s1'), stamp('s2')])).toBe('s2');
    expect(at([text('t1'), text('t2')], [])).toBe('t2');
    expect(at([], [])).toBeUndefined();
  });

  it('ANN-044 ANN-051 a drag moves by what was dragged, keeps everything else and gives a new id', () => {
    const note = stamp('s', { sizePt: 30, color: '#123456' });
    const moved = movedNote(note, 'n', DISPLAY, { pageIndex: 0, box: DISPLAY }, { x: 15, y: -5 });
    expect(moved).toEqual({ ...note, id: 'n', at: { x: note.at.x + 15, y: note.at.y + 5 } });
  });

  it('ANN-052 dropped onto a page it lies where it was dropped and takes that page rotation only on another one', () => {
    const turned: PageBox = { view: [0, 0, 600, 800], rotate: 90 };
    const note = text('t');
    for (const to of [{ pageIndex: 0, box: DISPLAY }, { pageIndex: 1, box: turned }]) {
      const delta = { x: 40, y: 310 };
      const moved = movedNote(note, 'n', DISPLAY, to, delta);
      const shownBefore = userToDisplay(note.at, DISPLAY);
      const shownAfter = userToDisplay(moved.at, to.box);
      expect(shownAfter.x).toBeCloseTo(shownBefore.x + delta.x, 6);
      expect(shownAfter.y).toBeCloseTo(shownBefore.y + delta.y, 6);
      expect(moved.pageIndex).toBe(to.pageIndex);
      expect(moved.rotate).toBe(to.pageIndex === 0 ? 0 : 90);
    }
  });

  it('ANN-014 ANN-045 an edit takes the one side out and puts the other in, and undo reverts it', () => {
    const start: AnnotationSet = { strokes: [], texts: [text('a'), text('b')], stamps: [stamp('c')] };
    const action = { kind: 'edit', before: { ...NO_ANNOTATIONS, texts: [start.texts[0]!], stamps: [start.stamps[0]!] }, after: NO_ANNOTATIONS } as const;
    const done = applyEditAction(start, action, 'redo');
    expect([done.texts.map((t) => t.id), done.stamps]).toEqual([['b'], []]);
    const undone = applyEditAction(done, action, 'undo');
    expect(undone.texts.map((t) => t.id).sort()).toEqual(['a', 'b']);
    expect(undone.stamps).toEqual(start.stamps);
  });
});
