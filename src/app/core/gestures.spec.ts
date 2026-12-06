// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  classifyTrackCases,
  doubleTapCases,
  gestureLimits,
  pinchCases,
  pointerPolicyCases,
  tapZoneCases,
  tapZones,
  wheelCases,
  wheelConfig,
} from './fixtures/gestures.cases';
import { classifyTrack, heldPinchFactor, isDoubleTap, pinchStep, pointerPolicy, tapZoneOf, WHEEL_INITIAL, wheelStep } from './gestures';

const DIGITS = 9;

describe('classifyTrack', () => {
  for (const c of classifyTrackCases) {
    it(`${c.req} ${c.id}: ${c.name}`, () => {
      expect(classifyTrack(c.track, c.viewportWidth, gestureLimits)).toBe(c.expected);
    });
  }
});

describe('tapZoneOf', () => {
  for (const c of tapZoneCases) {
    it(`${c.req} ${c.id}: x=${c.x}`, () => {
      expect(tapZoneOf(c.x, c.viewportWidth, tapZones)).toBe(c.expected);
    });
  }
});

describe('isDoubleTap', () => {
  for (const c of doubleTapCases) {
    it(`${c.req} ${c.id}`, () => {
      expect(isDoubleTap(c.a, c.b, c.limits)).toBe(c.expected);
    });
  }
});

describe('wheelStep', () => {
  for (const c of wheelCases) {
    it(`${c.req} ${c.id}: ${c.name}`, () => {
      let state = WHEEL_INITIAL;
      const steps: Array<-1 | 0 | 1> = [];
      for (const event of c.events) {
        const result = wheelStep(state, event, wheelConfig);
        state = result.state;
        steps.push(result.step);
      }
      expect(steps).toEqual(c.expectedSteps);
      expect(state.accum).toBeCloseTo(c.expectedFinalState.accum, DIGITS);
      expect(state.lastT).toBeCloseTo(c.expectedFinalState.lastT, DIGITS);
      expect(state.stepT).toEqual(c.expectedFinalState.stepT);
    });
  }
});

describe('pinchStep', () => {
  for (const c of pinchCases) {
    it(`${c.req} ${c.id}: ${c.name}`, () => {
      expect(pinchStep(c.previous, c.next)).toEqual(c.expected);
    });
  }
});

describe('heldPinchFactor', () => {
  const limits = { min: 1, max: 4 };

  it('NAV-034 within the limits the zoom changes by the factor of the move', () => {
    expect(heldPinchFactor(1, 1, 1.5, limits)).toBe(1.5);
    expect(heldPinchFactor(1, 1.5, 4 / 3, limits)).toBeCloseTo(4 / 3, DIGITS);
  });

  it('ANN-018 at the maximum, fingers that move one after the other leave the zoom as it was', () => {
    // one finger leads: the distance triples, then returns when the other follows
    expect(heldPinchFactor(4, 1, 3, limits)).toBe(1);
    expect(heldPinchFactor(4, 3, 1 / 3, limits)).toBe(1);
    // one finger trails: the zoom goes down and comes back
    expect(heldPinchFactor(4, 1, 0.5, limits) * heldPinchFactor(4, 0.5, 2, limits)).toBeCloseTo(1, DIGITS);
  });

  it('NAV-028 the same holds at the minimum', () => {
    expect(heldPinchFactor(1, 1, 0.5, limits)).toBe(1);
    expect(heldPinchFactor(1, 0.5, 2, limits)).toBe(1);
  });
});

describe('pointerPolicy', () => {
  for (const c of pointerPolicyCases) {
    it(`${c.req} ${c.id}: ${c.name}`, () => {
      expect(pointerPolicy(c.ctx)).toEqual(c.expected);
    });
  }
});

describe('pointerPolicy in the settings mode', () => {
  it('UIX-025 the settings mode takes no pointer: no drawing, panning, tap zones or swipes', () => {
    for (const { ctx } of pointerPolicyCases) {
      expect(pointerPolicy({ ...ctx, mode: 'settings' })).toEqual({ role: 'none', pan: false, tapZones: false, swipes: false });
    }
  });
});
