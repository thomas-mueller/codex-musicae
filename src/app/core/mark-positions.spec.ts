// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { generatePlayingOrderCases } from './fixtures/playing-order.cases';
import { startOrderCases } from './fixtures/playing-order-start.cases';
import { MIXED_INPUT, MIXED_MARKS, VIEW_COUNTS } from './fixtures/position-input.cases';
import { markPositions, positionInput, replayArrivals } from './mark-positions';
import type { PositionInput } from './mark-positions';
import { derivePlayingOrderInput } from './playing-order';

const MAX = 20000;
const EMPTY: PositionInput = { jumps: [], breaks: [], stops: [] };
const marks = (over: Partial<PositionInput>): PositionInput => ({ ...EMPTY, ...over });

describe('replayArrivals', () => {
  for (const c of generatePlayingOrderCases) {
    it(`PLY-015 ${c.id}: the replay keeps as many systems as the playing order (${c.name})`, () => {
      const jumps = c.input.jumps.map((j, i) => ({ ...j, id: i + 1, exit: j.exit !== undefined }));
      const replay = replayArrivals({ ...EMPTY, jumps, stops: [...c.input.stops] }, c.input.systemCount, c.input.maxLength);
      expect(replay.entryCount).toBe(c.expected.entries.length);
    });
  }
});

describe('markPositions', () => {
  it('MRK-052 a jump sits between the system played before and the one played next, as playing-order numbers', () => {
    // 1 2 3 4 | jump 4 -> 0 | 1 2 3 4: the jump fires after the 4th system played, the 5th is the repeated first system.
    const positions = markPositions(marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }] }), 4, MAX);
    expect(positions.jumps.get(1)).toMatchObject({ previous: 4, next: 5 });
  });

  it('MRK-052 a jump of the second pass is met at the second arrival', () => {
    const positions = markPositions(marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }, { origin: 2, target: 1, pass: 2, id: 2 }] }), 4, MAX);
    // 1 2 3 4 | 1 2 | -> 1 | 2 ...: the second arrival at 2 is after 6 systems, the next one played is the 7th.
    expect(positions.jumps.get(2)).toMatchObject({ previous: 6, next: 7 });
  });

  it('MRK-052 a jump at the very start has no previous system; a jump to the end has no next one', () => {
    const start = markPositions(marks({ jumps: [{ origin: 0, target: 2, pass: 1, id: 1 }] }), 4, MAX);
    expect(start.jumps.get(1)).toMatchObject({ previous: null, next: 1 });
    const end = markPositions(marks({ jumps: [{ origin: 2, target: 4, pass: 1, id: 1 }] }), 4, MAX);
    expect(end.jumps.get(1)).toMatchObject({ previous: 2, next: null });
  });

  it('MRK-048 a slide break is met where its junction is first arrived at', () => {
    const positions = markPositions(marks({ breaks: [3] }), 4, MAX);
    expect(positions.breaks.get(3)).toMatchObject({ previous: 3, next: 4 });
  });

  it('MRK-040 a stop ends the order after the system played before it and has no next system', () => {
    const positions = markPositions(marks({ stops: [2] }), 4, MAX);
    expect(positions.stops.get(2)).toMatchObject({ previous: 2, next: null });
  });

  it('MRK-005 MRK-040 a stop on the last system ends the order where it ends anyway and is labelled by the system before it', () => {
    const positions = markPositions(marks({ stops: [4] }), 4, MAX);
    expect(positions.stops.get(4)).toMatchObject({ previous: 4, next: null });
  });

  it('PLY-008 a stop acts at its last arrival: a repeated junction is passed before it', () => {
    const positions = markPositions(marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }], stops: [2] }), 4, MAX);
    expect(positions.stops.get(2)).toMatchObject({ previous: 6, next: null }); // 1 2 3 4 1 2 | stop
  });

  it('MRK-040 marks that are never reached are missing: behind a stop, shadowed, never arrived at', () => {
    const positions = markPositions(
      marks({ jumps: [{ origin: 4, target: 3, pass: 1, id: 1 }, { origin: 3, target: 0, pass: 9, id: 2 }], breaks: [3], stops: [2] }),
      4,
      MAX,
    );
    // 1 2 | stop at 2: the jump at 4, the break at 3 and the jump with pass 9 all lie behind it or never fire.
    expect([...positions.jumps.keys()]).toEqual([]);
    expect([...positions.breaks.keys()]).toEqual([]);
    expect(positions.stops.get(2)).toMatchObject({ previous: 2, next: null });
  });

  it('MRK-040 a jump shadowed by an earlier jump with the same origin and pass is not reached', () => {
    const positions = markPositions(marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }, { origin: 4, target: 2, pass: 1, id: 2 }] }), 4, MAX);
    expect([...positions.jumps.keys()]).toEqual([1]);
  });

  it('MRK-040 the arrival index orders the marks as they are played', () => {
    const positions = markPositions(marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }], breaks: [3], stops: [] }), 4, MAX);
    expect(positions.breaks.get(3)!.index).toBeLessThan(positions.jumps.get(1)!.index);
  });
});

describe('with a start mark', () => {
  for (const c of startOrderCases) {
    it(`PLY-015 ${c.id}: the replay keeps as many systems as the playing order (${c.name})`, () => {
      const { systemCount, startJunction } = derivePlayingOrderInput(c.marks, c.counts, c.maxLength);
      const replay = replayArrivals(positionInput(c.marks, c.counts), systemCount, c.maxLength, startJunction);
      expect(replay.entryCount).toBe(c.expected.entries.length);
      expect(replay.arrivals[0]?.junction).toBe(startJunction);
    });
  }

  it('PLY-015 the first mark met after the start has no system played before it', () => {
    const positions = markPositions({ ...EMPTY, breaks: [2] }, 4, MAX, 2);
    expect(positions.breaks.get(2)).toMatchObject({ previous: null, next: 1 });
  });
});

describe('positionInput', () => {
  it('MRK-001 PLY-017 takes right sides as junction k and left sides as junction k-1, and a jump into another file as an exit', () => {
    expect(positionInput(structuredClone(MIXED_MARKS), VIEW_COUNTS)).toStrictEqual(MIXED_INPUT);
  });

  it('PLY-017 the order ends where a jump into another file fires: nothing is played behind it', () => {
    const exit: PositionInput = { ...EMPTY, jumps: [{ id: 1, origin: 2, target: 2, pass: 1, exit: true }], breaks: [3] };
    const positions = markPositions(exit, 4, 100);
    expect(positions.jumps.get(1)).toMatchObject({ previous: 2, next: null });
    expect(positions.breaks.size).toBe(0);
  });
});
