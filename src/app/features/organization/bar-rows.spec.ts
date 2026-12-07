// @vitest-environment node
import { EMPTY_SYSTEM_MARKS } from '../../core';
import type { SystemInfo } from '../../core';
import { barKey, barLines } from './bar-rows';

const box = { x: 0, y: 0, width: 500, height: 100 };
/** Page 0 holds system 1, page 1 systems 2 and 3. */
const systems: SystemInfo[] = [
  { index: 1, pageIndex: 0, box },
  { index: 2, pageIndex: 1, box },
  { index: 3, pageIndex: 1, box },
];
const counts = [1, 2];

describe('barLines', () => {
  it('MRK-053 the start line lies on the gap before its system, stop and break lines on the gap after theirs', () => {
    const marks = {
      ...EMPTY_SYSTEM_MARKS,
      start: { at: { pageIndex: 1, system: 1 } },
      stops: [{ at: { pageIndex: 1, system: 1 } }],
      breaks: [{ at: { pageIndex: 0, system: 1 } }],
    };
    expect(Object.fromEntries(barLines(marks, systems, counts, []))).toEqual({
      // junction 1 is on a page change: the start takes the bar on the page of system 2, the break the one of system 1
      [barKey(1, 1)]: { start: true, stop: false, break: false },
      [barKey(2, 1)]: { start: false, stop: true, break: false },
      [barKey(1, 0)]: { start: false, stop: false, break: true },
    });
  });

  it('MRK-053 several lines in one gap are all kept, and a mark without its system draws none', () => {
    const marks = {
      ...EMPTY_SYSTEM_MARKS,
      start: { at: { pageIndex: 1, system: 2 } },
      stops: [{ at: { pageIndex: 1, system: 1 } }, { at: { pageIndex: 4, system: 1 } }],
      breaks: [{ at: { pageIndex: 1, system: 1 } }],
    };
    expect(Object.fromEntries(barLines(marks, systems, counts, []))).toEqual({ [barKey(2, 1)]: { start: true, stop: true, break: true } });
  });
});
