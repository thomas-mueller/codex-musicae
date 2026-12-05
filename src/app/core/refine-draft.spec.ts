// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { handleAt, rectFromDrag, refinablePage, resizeRect } from './refine-draft';
import type { Handle } from './refine-draft';
import { frozen } from '../../testing/deep-freeze';

const PAGE = { width: 600, height: 800 };
const r = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const p = (x: number, y: number) => ({ x, y });
const RECT = r(100, 200, 300, 100);

describe('rectFromDrag', () => {
  it('ORG-034 takes a drag in any direction', () => {
    for (const [from, to] of [[p(100, 200), p(400, 300)], [p(400, 300), p(100, 200)], [p(100, 300), p(400, 200)]] as const) {
      expect(rectFromDrag(from, to, PAGE)).toEqual(RECT);
    }
  });

  it('ORG-034 keeps the rectangle inside the page', () => {
    expect(rectFromDrag(p(-50, 700), p(700, 900), PAGE)).toEqual(r(0, 700, 600, 100));
  });
});

describe('handleAt', () => {
  const cases: [string, number, number, Handle | null][] = [
    ['top left corner', 100, 200, 'nw'], ['top right corner', 405, 196, 'ne'], ['bottom left corner', 96, 304, 'sw'],
    ['bottom right corner', 400, 300, 'se'], ['top edge', 250, 205, 'n'], ['bottom edge', 250, 292, 's'],
    ['left edge', 108, 250, 'w'], ['right edge', 409, 250, 'e'], ['interior', 250, 250, null], ['far outside', 250, 150, null],
    ['beside the top edge but past its end', 450, 200, null],
  ];
  for (const [name, x, y, expected] of cases) {
    it(`ORG-034 ${name}`, () => {
      expect(handleAt(frozen(RECT), p(x, y), 10)).toBe(expected);
    });
  }

  it('ORG-034 takes the nearer of two opposite edges of a small rectangle', () => {
    expect(handleAt(r(100, 100, 8, 8), p(107, 101), 10)).toBe('ne');
  });
});

describe('resizeRect', () => {
  const cases: [Handle, number, number, ReturnType<typeof r>][] = [
    ['nw', 50, 150, r(50, 150, 350, 150)], ['n', 0, 150, r(100, 150, 300, 150)], ['ne', 450, 150, r(100, 150, 350, 150)],
    ['e', 450, 0, r(100, 200, 350, 100)], ['se', 450, 350, r(100, 200, 350, 150)], ['s', 0, 350, r(100, 200, 300, 150)],
    ['sw', 50, 350, r(50, 200, 350, 150)], ['w', 50, 0, r(50, 200, 350, 100)],
  ];
  for (const [handle, x, y, expected] of cases) {
    it(`ORG-034 moves the edges of the handle ${handle}`, () => {
      expect(resizeRect(frozen(RECT), handle, p(x, y), PAGE)).toEqual(expected);
    });
  }

  it('ORG-034 lets an edge pass the opposite one and stops at the page', () => {
    expect(resizeRect(RECT, 'w', p(500, 0), PAGE)).toEqual(r(400, 200, 100, 100));
    expect(resizeRect(RECT, 'se', p(900, 900), PAGE)).toEqual(r(100, 200, 500, 600));
  });
});

describe('refinablePage', () => {
  const states = ['done', 'failed', 'skipped', 'pending', 'done'] as const;

  it('ORG-040 allows finished pages of the usable prefix, with or without a result', () => {
    expect(states.map((_, i) => refinablePage(i, states, undefined, false))).toEqual([true, true, true, false, false]);
    expect(refinablePage(5, states, undefined, false)).toBe(false);
  });

  it('ORG-040 refuses the pages a rerun is replacing and every page while V1 marks wait', () => {
    expect(refinablePage(0, states, null, false)).toBe(false);
    expect(refinablePage(0, states, 0, false)).toBe(false);
    expect(refinablePage(1, states, 0, false)).toBe(true);
    expect(refinablePage(0, states, undefined, true)).toBe(false);
  });
});
