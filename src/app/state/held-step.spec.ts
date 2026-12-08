import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { CLOCK } from './clock';
import { HeldStep } from './held-step';
import { OrgViewStore } from './org-view.store';
import { FakeClock } from './testing/fake-clock';
import { UiStore } from './ui.store';

const DELAY = TUNABLES.layout.longPressMs;
const INTERVAL = TUNABLES.gestures.holdRepeatIntervalMs;
/** Pages that can be stepped to from the first one. */
const PAGES_AHEAD = 5;

describe('HeldStep', () => {
  function setup() {
    const clock = new FakeClock();
    TestBed.configureTestingModule({ providers: [provideTestPorts(), { provide: CLOCK, useValue: clock }] });
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    let page = 0;
    const org = TestBed.inject(OrgViewStore);
    Object.defineProperty(org, 'canNext', { value: () => page < PAGES_AHEAD });
    const held = TestBed.inject(HeldStep);
    const step = vi.fn(() => void page++);
    return { clock, ui, held, step };
  }

  it('NAV-029 repeats after the delay and then at the interval until it is stopped', () => {
    const { clock, held, step } = setup();
    const stop = held.hold(1, step, DELAY);
    clock.advance(DELAY - 1);
    expect(step).not.toHaveBeenCalled();
    clock.advance(1);
    expect(step).toHaveBeenCalledTimes(1);
    clock.advance(2 * INTERVAL);
    expect(step).toHaveBeenCalledTimes(3);
    stop();
    clock.advance(5 * INTERVAL);
    expect(step).toHaveBeenCalledTimes(3);
  });

  it('NAV-029 ends at the last page', () => {
    const { clock, held, step } = setup();
    held.hold(1, step, DELAY);
    clock.advance(DELAY + 20 * INTERVAL);
    expect(step).toHaveBeenCalledTimes(PAGES_AHEAD);
  });

  it('NAV-029 waits while a stroke is drawn and ends when the mode changes', () => {
    const { clock, ui, held, step } = setup();
    ui.strokeInProgress.set(true);
    held.hold(1, step, DELAY);
    clock.advance(DELAY + INTERVAL);
    expect(step).not.toHaveBeenCalled();
    ui.strokeInProgress.set(false);
    clock.advance(INTERVAL);
    expect(step).toHaveBeenCalledTimes(1);
    ui.setMode('presentation');
    clock.advance(INTERVAL);
    ui.setMode('organization');
    clock.advance(5 * INTERVAL);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it('NAV-029 slide mode does not repeat', () => {
    const { clock, ui, held, step } = setup();
    ui.setMode('presentation');
    held.hold(1, step, DELAY);
    clock.advance(DELAY + 5 * INTERVAL);
    expect(step).not.toHaveBeenCalled();
  });
});
