// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { pickNext } from './scheduler';
import type { SchedulerContext, TaskClass } from './scheduler';

const HIDDEN: SchedulerContext = { userActive: false, hidden: true, batterySaver: null, strokeInProgress: false };
const picked = (cls: TaskClass, ctx: SchedulerContext) => pickNext([{ id: cls, cls, seq: 0 }], ctx)?.cls ?? null;

describe('scheduler with a hidden app', () => {
  it('DET-028 detection waits unless the context lets it go on', () => {
    expect(picked('detection', HIDDEN)).toBeNull();
    expect(picked('detection', { ...HIDDEN, detectionWhenHidden: false })).toBeNull();
  });

  it('DET-027 detection goes on when the context says so', () => {
    expect(picked('detection', { ...HIDDEN, detectionWhenHidden: true })).toBe('detection');
  });

  it('DET-027 the other reasons to wait still hold', () => {
    expect(picked('detection', { ...HIDDEN, detectionWhenHidden: true, userActive: true })).toBeNull();
    expect(picked('detection', { ...HIDDEN, detectionWhenHidden: true, batterySaver: true })).toBeNull();
  });

  it('DET-027 NFR-003 prefetch waits in a hidden app either way', () => {
    expect(picked('prefetch', { ...HIDDEN, detectionWhenHidden: true })).toBeNull();
  });
});
