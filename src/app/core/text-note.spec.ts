// @vitest-environment node
import { TEXT_METRICS } from '../../config/text-metrics';
import { synComposition } from './fixtures/annotation.cases';
import type { PageBox, PageRotation, Point } from './geometry';
import { PAGE_ROTATIONS, userToDisplay } from './geometry';
import {
  applyTextAction, lineWidth, newTextAnchor, placeTexts, sanitizeText, textAnchorOfRect, textAt, textBoxSize, textRect, trimmedText,
} from './text-note';
import type { TextNote } from './text-note';

const BOX: PageBox = { view: [30, 50, 630, 850], rotate: 0 };
const note = (patch: Partial<TextNote> = {}): TextNote => ({
  id: 't', pageIndex: 0, at: { x: 100, y: 700 }, text: 'AV\nWWW', sizePt: 10, color: '#000000', rotate: 0, ...patch,
});

describe('text annotation geometry', () => {
  it('SAV-018 a line is as wide as the sum of its characters, without kerning', () => {
    expect(lineWidth('AV', 10, TEXT_METRICS)).toBeCloseTo((667 + 667) / 100, 9);
    expect(lineWidth('', 10, TEXT_METRICS)).toBe(0);
  });

  it('ANN-041 the box is as wide as the longest line and one line height per line', () => {
    const size = textBoxSize('AV\nWWW\n', 10, TEXT_METRICS);
    expect(size.width).toBeCloseTo(3 * 9.44, 9);
    expect(size.height).toBeCloseTo(3 * 10 * TEXT_METRICS.lineHeight, 9);
  });

  it.each(PAGE_ROTATIONS)('SAV-018 on a page turned by %s the text reads upright and its corner is found again from the rectangle', (rotate: PageRotation) => {
    const written = note({ rotate });
    const box = { ...BOX, rotate };
    const rect = textRect(written, TEXT_METRICS);
    expect(textAnchorOfRect(rect, rotate)).toEqual(written.at);
    const start = userToDisplay(written.at, box);
    const corners = [{ x: rect[0], y: rect[1] }, { x: rect[2], y: rect[3] }].map((p) => userToDisplay(p, box));
    const { width, height } = textBoxSize(written.text, written.sizePt, TEXT_METRICS);
    expect(Math.min(...corners.map((p) => p.x))).toBeCloseTo(start.x, 9);
    expect(Math.min(...corners.map((p) => p.y))).toBeCloseTo(start.y, 9);
    expect(Math.max(...corners.map((p) => p.x))).toBeCloseTo(start.x + width, 9);
    expect(Math.max(...corners.map((p) => p.y))).toBeCloseTo(start.y + height, 9);
  });

  it('ANN-040 a new text starts so that the tap is the left end of the middle of its first line', () => {
    const tap: Point = { x: 100, y: 200 };
    const display = userToDisplay(newTextAnchor(BOX, tap, 10, TEXT_METRICS), BOX);
    expect(display.x).toBeCloseTo(tap.x, 9);
    expect(display.y + (10 * TEXT_METRICS.lineHeight) / 2).toBeCloseTo(tap.y, 9);
  });

  it('ANN-040 characters the font cannot write are left out, tabs become spaces, line breaks one kind', () => {
    expect(sanitizeText('a\tb\r\nc\rd łřΩ♭ é€', TEXT_METRICS)).toBe('a b\nc\nd  é€');
  });

  it('ANN-042 a blank text is empty; blank space at the end is dropped, at the start kept', () => {
    expect(trimmedText(' \n \n')).toBe('');
    expect(trimmedText('  p  \n\n')).toBe('  p');
  });

  it('ANN-012 a text is placed on every occurrence of its page on the slide and left out where it does not touch', () => {
    const display = { view: [0, 0, 600, 800], rotate: 0 } as const;
    const [first] = synComposition.contents;
    const inside = note({ at: { x: first!.source.x + 1, y: 800 - first!.source.y - 1 } });
    const placed = placeTexts(synComposition, (page) => (page === first!.pageIndex ? [inside] : []), () => display, TEXT_METRICS);
    expect(placed.length).toBeGreaterThan(0);
    expect(placed[0]?.right).toEqual({ x: 1, y: 0 });
    expect(placed[0]?.down).toEqual({ x: 0, y: 1 });
    const far = note({ at: { x: -5000, y: -5000 } });
    expect(placeTexts(synComposition, () => [far], () => display, TEXT_METRICS)).toEqual([]);
  });

  it('ANN-042 a point on a text or just beside it finds the topmost one', () => {
    const at = { x: 40, y: 500 };
    const below = note({ id: 'below', at });
    const above = note({ id: 'above', at });
    const hit = (point: Point, pad: number) => textAt([below, above], point, pad, TEXT_METRICS)?.id;
    expect(hit({ x: 41, y: 497 }, 0)).toBe('above');
    expect(hit({ x: 37, y: 497 }, 0)).toBeUndefined();
    expect(hit({ x: 37, y: 497 }, 4)).toBe('above');
  });

  it('ANN-014 an action adds, replaces or removes one text, and undo reverts it', () => {
    const a = note({ id: 'a' });
    const b = note({ id: 'b', text: 'other' });
    for (const [before, after] of [[null, a], [a, b], [a, null]] as const) {
      const action = { kind: 'text', before, after } as const;
      const start = before ? [before] : [];
      const done = applyTextAction(start, action, 'redo');
      expect(done).toEqual(after ? [after] : []);
      expect(applyTextAction(done, action, 'undo')).toEqual(start);
    }
  });
});
