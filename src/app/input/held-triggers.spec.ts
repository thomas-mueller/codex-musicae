import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { CLOCK } from '../state/clock';
import { OrgViewStore } from '../state/org-view.store';
import { FakeClock } from '../state/testing/fake-clock';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import type { Command } from './command-bus';
import { KeyboardInput } from './keyboard-input';

const DELAY = TUNABLES.layout.longPressMs;
const INTERVAL = TUNABLES.gestures.holdRepeatIntervalMs;
describe('held triggers', () => {
  let clock: FakeClock;
  let commands: Command['type'][];
  let doc: Document;

  beforeEach(() => {
    clock = new FakeClock();
    TestBed.configureTestingModule({ providers: [provideTestPorts(), { provide: CLOCK, useValue: clock }] });
    TestBed.inject(UiStore).hasDocument.set(true);
    const org = TestBed.inject(OrgViewStore); // room to step both ways
    Object.defineProperty(org, 'canNext', { value: () => true });
    Object.defineProperty(org, 'canPrevious', { value: () => true });
    commands = [];
    TestBed.inject(CommandBus).commands$.subscribe((command) => commands.push(command.type));
    TestBed.inject(KeyboardInput);
    doc = TestBed.inject(DOCUMENT);
  });

  function key(type: 'keydown' | 'keyup', code: string, repeat = false): KeyboardEvent {
    const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, code, repeat });
    doc.body.dispatchEvent(event);
    return event;
  }

  it('NAV-029 a held key steps at once, then repeats until its release', () => {
    key('keydown', 'PageDown');
    expect(commands).toEqual(['Next']);
    clock.advance(DELAY + INTERVAL);
    expect(commands).toEqual(['Next', 'Next', 'Next']);
    key('keyup', 'KeyA'); // another key
    clock.advance(INTERVAL);
    expect(commands).toHaveLength(4);
    key('keyup', 'PageDown');
    clock.advance(5 * INTERVAL);
    expect(commands).toHaveLength(4);
  });

  it('NAV-004 NAV-029 the repeats of the system do nothing and do not scroll; losing the focus ends the repetition', () => {
    key('keydown', 'PageUp');
    const repeat = key('keydown', 'PageUp', true);
    expect(repeat.defaultPrevented).toBe(true);
    expect(commands).toEqual(['Previous']);
    doc.defaultView!.dispatchEvent(new Event('blur'));
    clock.advance(DELAY + 5 * INTERVAL);
    expect(commands).toEqual(['Previous']);
  });
});
