// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  forcedBreaksCases, generatePlayingOrderCases, isValidJumpCases, isValidMarkJunctionCases, systemNumbersCases,
} from './fixtures/playing-order.cases';
import {
  forcedBreaks, generatePlayingOrder, isValidJump, isValidMarkJunction, keepEffectiveStop, systemNumbers,
} from './playing-order';
import { EMPTY_SYSTEM_MARKS } from './marks';
import { caseTitle, expectCloseDeep } from '../../testing/expect-close-deep';

describe('generatePlayingOrder', () => {
  for (const c of generatePlayingOrderCases) {
    it(caseTitle(c, 'PLY-015'), () => {
      expectCloseDeep(generatePlayingOrder(c.input), c.expected);
    });
  }

  it('PLY-015 invariants hold for every fixture input', () => {
    for (const c of generatePlayingOrderCases) {
      const order = generatePlayingOrder(c.input);
      for (const e of order.entries) {
        expect(e).toBeGreaterThanOrEqual(1);
        expect(e).toBeLessThanOrEqual(c.input.systemCount);
      }
      expect(order.between.length).toBe(Math.max(0, order.entries.length - 1));
      order.between.forEach((b, i) => expect(b[0]).toBe(order.entries[i]));
      expect(generatePlayingOrder(c.input)).toEqual(order);
    }
  });

  it('NFR-001 N = 2000 without jumps returns 2000 entries in under 100 ms', () => {
    const systemCount = 2000;
    const maxMs = 100;
    const start = performance.now();
    const order = generatePlayingOrder({ systemCount, jumps: [], stops: [], maxLength: 20000 });
    const elapsed = performance.now() - start;
    expect(order.entries.length).toBe(systemCount);
    expect(elapsed).toBeLessThan(maxMs);
  });
});

describe('systemNumbers', () => {
  for (const c of systemNumbersCases) {
    it(caseTitle(c, 'PLY-010'), () => {
      expect(systemNumbers(generatePlayingOrder(c.input), c.input.systemCount)).toEqual(c.expected);
    });
  }
});

describe('forcedBreaks', () => {
  for (const c of forcedBreaksCases) {
    it(caseTitle(c, 'PLY-011'), () => {
      expect(forcedBreaks(generatePlayingOrder(c.input), new Set(c.breaks))).toEqual(c.expected);
    });
  }
});

describe('isValidJump', () => {
  for (const c of isValidJumpCases) {
    it(`${c.req} ${c.id}: ${JSON.stringify(c.jump)} with ${c.systemCount} systems`, () => {
      expect(isValidJump(c.jump, c.systemCount)).toBe(c.expected);
    });
  }
});

describe('isValidMarkJunction', () => {
  for (const c of isValidMarkJunctionCases) {
    it(`${c.req} ${c.id}: junction ${c.junction} with ${c.systemCount} systems`, () => {
      expect(isValidMarkJunction(c.junction, c.systemCount)).toBe(c.expected);
    });
  }
});

describe('keepEffectiveStop', () => {
  const at = (system: number) => ({ pageIndex: 0, system });
  const marks = { ...EMPTY_SYSTEM_MARKS, stops: [{ at: at(1) }, { at: at(3), text: 'Fine' }] };

  it('MRK-055 of several stops the one that ends the playing order stays', () => {
    // the start mark is on system 3, so the stop of system 1 is never reached
    const started = { ...marks, start: { at: at(3) } };
    expect(keepEffectiveStop(started, [4], 100).stops).toEqual([{ at: at(3), text: 'Fine' }]);
    expect(keepEffectiveStop(marks, [4], 100).stops).toEqual([{ at: at(1) }]);
  });

  it('MRK-055 with none reached the first stays; one stop is left as it is', () => {
    const behind = { ...marks, start: { at: at(4) }, stops: [{ at: at(1) }, { at: at(2) }] };
    expect(keepEffectiveStop(behind, [4], 100).stops).toEqual([{ at: at(1) }]);
    const one = { ...marks, stops: [{ at: at(3) }] };
    expect(keepEffectiveStop(one, [4], 100)).toBe(one);
  });
});
