import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { PEN_INITIAL } from '../core';
import { PREFERENCES } from '../ports/preferences';
import { memoryPreferences } from './testing/fake-ports';
import { StylusStore } from './stylus.store';

describe('StylusStore', () => {
  it('STY-004 starts without a pen and follows every pen event at once', () => {
    const store = TestBed.inject(StylusStore);
    expect(store.penNow()).toEqual(PEN_INITIAL);
    store.feedPen({ type: 'pen-down', t: 10 });
    store.feedPen({ type: 'pen-move', t: 20 });
    expect(store.penNow()).toEqual({ active: true, lastT: 20 });
    store.feedPen({ type: 'pen-up', t: 30 });
    expect(store.penNow()).toEqual({ active: false, lastT: 30 });
  });

  it('ANN-019 stored stylus preferences are neither read, written nor removed', () => {
    const preferences = { 'stylus.seen': true, 'stylus.allowFinger': false };
    const spies = memoryPreferences(preferences);
    const calls = [vi.spyOn(spies, 'get'), vi.spyOn(spies, 'set'), vi.spyOn(spies, 'remove')];
    TestBed.configureTestingModule({ providers: [{ provide: PREFERENCES, useValue: spies }] });
    const store = TestBed.inject(StylusStore);
    store.feedPen({ type: 'pen-down', t: 10 });
    for (const call of calls) {
      expect(call).not.toHaveBeenCalled();
    }
    expect(store.penNow()).toEqual({ active: true, lastT: 10 });
  });
});
