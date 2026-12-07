// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { pickInView, slideShape } from './slide-shape';
import { slideBoundaries } from './slides';
import type { SlidePlan } from './slides';

const region = (pageIndex: number, x: number, y: number, width: number, height: number) => ({
  pageIndex, firstSystem: 1, lastSystem: 1, area: { x, y, width, height }, entryStart: 0, entryEnd: 0,
});
const plan = (width: number, height: number, stackHeight: number, regions = [region(2, 10, 100, 200, stackHeight)]): SlidePlan => ({
  entryStart: 0, entryEnd: 0, regions, width, height, stackHeight, enlarged: false,
});

describe('slideShape', () => {
  it('SLD-033 the whole slide, centred on the content of a slide with room to spare', () => {
    expect(slideShape(plan(200, 150, 90))).toEqual({ pageIndex: 2, rect: { x: 10, y: 70, width: 200, height: 150 } });
  });

  it('SLD-033 an enlarged slide is as tall as its content and wider than it', () => {
    expect(slideShape(plan(400, 300, 300))).toEqual({ pageIndex: 2, rect: { x: -90, y: 100, width: 400, height: 300 } });
  });

  it('SLD-033 with several regions it lies on the page of the first, above it by half the spare height', () => {
    const regions = [region(0, 0, 500, 200, 40), region(1, 0, 20, 200, 60)];
    expect(slideShape(plan(200, 150, 100, regions))).toEqual({ pageIndex: 0, rect: { x: 0, y: 475, width: 200, height: 150 } });
  });

  it('SLD-033 a slide without a region has no shape', () => {
    expect(slideShape(plan(200, 150, 0, []))).toBeNull();
  });
});

describe('pickInView', () => {
  const view = { x: 0, y: 100, width: 300, height: 200 };
  const at = (y: number, height = 50, x = 0) => ({ x, y, width: 100, height });

  it('SLD-033 the topmost rectangle completely in view, not one above it that is cut', () => {
    expect(pickInView([at(200), at(80), at(120)], view)).toEqual(at(120));
  });

  it('SLD-033 if none is completely in view, the topmost that is partly in it', () => {
    expect(pickInView([at(250, 100), at(60, 100)], view)).toEqual(at(60, 100));
    expect(pickInView([at(120, 50, 250)], view)).toEqual(at(120, 50, 250)); // cut at the side
  });

  it('SLD-033 half a pixel of measuring noise still counts as complete', () => {
    expect(pickInView([at(60, 100), at(99.6)], view)).toEqual(at(99.6));
  });

  it('SLD-033 none in view: nothing, also for an empty list', () => {
    expect(pickInView([at(0), at(300)], view)).toBeNull();
    expect(pickInView([], view)).toBeNull();
  });
});

describe('slideBoundaries', () => {
  const slides = (...ends: number[]) => ends.map((entryEnd) => ({ ...plan(200, 150, 90), entryEnd }));

  it('SLD-034 a junction where a slide ends and the next starts with the following system', () => {
    expect([...slideBoundaries(slides(1, 3, 5), [1, 2, 3, 4, 5, 6])]).toEqual([[2, 2], [4, 4]]);
  });

  it('SLD-034 none at the end of the piece, where the playing order jumps, and each junction once', () => {
    // 1 2 | 1 2 | 3: the first boundary jumps back, the second is the one after system 2
    expect([...slideBoundaries(slides(1, 3, 4), [1, 2, 1, 2, 3])]).toEqual([[2, 4]]);
    expect([...slideBoundaries(slides(0, 2, 3), [1, 2, 1, 2])]).toEqual([[1, 1]]);
    expect([...slideBoundaries([], [])]).toEqual([]);
  });
});
