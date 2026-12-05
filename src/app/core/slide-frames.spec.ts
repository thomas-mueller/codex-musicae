// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { numberBox, slideFrames } from './slide-frames';
import type { FrameStyle, SlideFrame } from './slide-frames';
import { buildSlides } from './slides';
import type { PageBreak, SystemGeom } from './slides';

const STYLE: FrameStyle = { colors: 3, styles: 2, separator: ', ', sizePt: 10, advanceEm: 0.6, insetPt: 2, sameAreaPt: 0.5 };
/** A system 100 high, as wide as `width`, at `y` of page `pageIndex`; its padded area is its box. */
const system = (index: number, y: number, pageIndex = 0, x = 50, width = 500): SystemGeom => {
  const box = { x, y, width, height: 100 };
  return { index, pageIndex, box, padded: box };
};
/** Slides 500 wide and `height` high of the entries (system numbers in playing order). */
function frames(systems: readonly SystemGeom[], entries: readonly number[], height: number, pageBreak: PageBreak = 'off'): SlideFrame[][] {
  const slides = buildSlides({ entries, forcedBreakAfter: entries.slice(1).map(() => false), systems, slideWidth: 500, aspectRatio: 500 / height }, pageBreak);
  return slideFrames(slides, 2, STYLE);
}
const rects = (list: readonly SlideFrame[]) => list.map((frame) => frame.rect);
const thin = (list: readonly SlideFrame[]) => list.map((frame) => [frame.thinTop, frame.thinBottom]);

describe('slideFrames', () => {
  it('ORG-052 one rectangle per slide, the area of its systems without the empty space around them', () => {
    const [page, other] = frames([system(1, 100), system(2, 200)], [1, 2], 300);
    expect(rects(page!)).toEqual([{ x: 50, y: 100, width: 500, height: 200 }]);
    expect(page![0]).toMatchObject({ slides: [1], thinTop: false, thinBottom: false });
    expect(other).toEqual([]);
  });

  it('ORG-052 a system narrower than the slide keeps its width', () => {
    const [page] = frames([system(1, 100, 0, 100, 300)], [1], 300);
    expect(rects(page!)).toEqual([{ x: 100, y: 100, width: 300, height: 100 }]);
  });

  it('ORG-052 separate pieces get one rectangle each, with the facing edges thin', () => {
    const systems = [system(1, 100), system(2, 300), system(3, 500)];
    const [page] = frames(systems, [3, 1], 240);
    expect(rects(page!)).toEqual([{ x: 50, y: 500, width: 500, height: 100 }, { x: 50, y: 100, width: 500, height: 100 }]);
    expect(thin(page!)).toEqual([[false, true], [true, false]]);
    expect(page!.map((frame) => frame.slides)).toEqual([[1], [1]]);
  });

  it('ORG-052 a slide over a page break has a rectangle on each page, thin at the break', () => {
    const [first, second] = frames([system(1, 650), system(2, 50, 1)], [1, 2], 200);
    expect(thin(first!)).toEqual([[false, true]]);
    expect(thin(second!)).toEqual([[true, false]]);
  });

  it('ORG-052 with n slides per page each part has its rectangle', () => {
    const [page] = frames([system(1, 100), system(2, 400)], [1, 2], 200, 2);
    expect(rects(page!).map((rect) => rect.y)).toEqual([100, 400]);
  });

  it('ORG-053 colors and styles rotate by slide number', () => {
    const systems = [0, 1, 2, 3].map((i) => system(i + 1, 20 + i * 180));
    const [page] = frames(systems, [1, 2, 3, 4], 100);
    expect(page!.map((frame) => [frame.color, frame.style])).toEqual([[0, 0], [1, 1], [2, 0], [0, 1]]);
  });

  it('ORG-054 slides of the same area are one rectangle, in the first style, with all their numbers', () => {
    const [page] = frames([system(1, 100), system(2, 400)], [1, 2, 1], 100);
    expect(page!.map((frame) => [frame.slides, frame.color, frame.style])).toEqual([[[1, 3], 0, 0], [[2], 1, 1]]);
  });

  it('ORG-055 a number sits inside the top right corner', () => {
    const [page] = frames([system(1, 100)], [1], 100);
    expect(page![0]!.corner).toBe('topRight');
    expect(numberBox(page![0]!.rect, '1', 'topRight', STYLE)).toEqual({ x: 542, y: 102, width: 6, height: 10 });
    expect(numberBox(page![0]!.rect, '1', 'bottomLeft', STYLE)).toEqual({ x: 52, y: 188, width: 6, height: 10 });
  });

  it('ORG-054 a taken corner gives way: top left, then bottom right', () => {
    // the bottom right corner of the first rectangle lies where the second would write its number
    const narrower = frames([system(1, 100, 0, 50, 500), system(2, 195, 0, 0, 500)], [1, 2], 100)[0]!;
    expect(narrower[1]!.rect).toEqual({ x: 0, y: 195, width: 500, height: 100 });
    expect(narrower.map((frame) => frame.corner)).toEqual(['topRight', 'topRight']);
    const same = frames([system(1, 100), system(2, 195)], [1, 2], 100)[0]!;
    expect(same.map((frame) => frame.corner)).toEqual(['topRight', 'bottomRight']); // both top corners hold one of the first's
  });

  it('ORG-054 with every corner taken the number stays top right', () => {
    const systems = [system(1, 100), system(2, 195), system(3, 290)];
    const [page] = frames(systems, [1, 3, 2], 100);
    expect(page![2]!.corner).toBe('topRight');
  });
});
