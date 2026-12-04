import { Component } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { CLOCK } from '../state/clock';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { FakeClock } from '../state/testing/fake-clock';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import type { Command } from './command-bus';
import { KeyboardInput } from './keyboard-input';
import { PointerStage } from './pointer-input';

const WIDTH = 1000;
const HEIGHT = 600;
const DELAY = TUNABLES.layout.longPressMs;
const INTERVAL = TUNABLES.gestures.holdRepeatIntervalMs;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

@Component({ selector: 'app-host', imports: [PointerStage], template: '<div appPointerStage></div>' })
class Host {}

describe('held triggers', () => {
  let clock: FakeClock;
  let commands: Command['type'][];
  let stage: HTMLElement;
  let doc: Document;

  beforeEach(async () => {
    clock = new FakeClock();
    TestBed.configureTestingModule({ providers: [provideTestPorts(), { provide: CLOCK, useValue: clock }] });
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await settle();
    const score = session.activeDocument() as DocumentStore;
    score.detection.reset(2);
    const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
    for (const pageIndex of [0, 1]) {
      score.detection.finish(pageIndex, 'done', { pageIndex, width: 600, height: 800, systems });
    }
    TestBed.inject(UiStore).hasDocument.set(true);
    TestBed.inject(UiStore).setMode('annotation');
    score.goToSlide(2); // room to step both ways; nothing here turns the slide itself
    commands = [];
    TestBed.inject(CommandBus).commands$.subscribe((command) => commands.push(command.type));
    TestBed.inject(KeyboardInput);
    const fixture = TestBed.createComponent(Host);
    stage = fixture.nativeElement.querySelector('div') as HTMLElement;
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT }) as DOMRect;
    stage.setPointerCapture = vi.fn();
    doc = TestBed.inject(DOCUMENT);
  });

  function key(type: 'keydown' | 'keyup', code: string, repeat = false): KeyboardEvent {
    const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, code, repeat });
    doc.body.dispatchEvent(event);
    return event;
  }

  function pointer(type: string, x: number, t: number, id = 1): void {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'timeStamp', { value: t });
    Object.assign(event, { pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: 300 });
    stage.dispatchEvent(event);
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

  it('NAV-029 a held tap zone repeats its step, and its release is no tap', () => {
    pointer('pointerdown', 900, 0);
    clock.advance(DELAY - 1);
    expect(commands).toEqual([]);
    clock.advance(1 + INTERVAL);
    expect(commands).toEqual(['Next', 'Next']);
    pointer('pointerup', 900, DELAY + INTERVAL);
    clock.advance(5 * INTERVAL);
    expect(commands).toEqual(['Next', 'Next']);
  });

  it('NAV-029 moving, a second finger or a release ends the hold; the center and an active tool start none', () => {
    pointer('pointerdown', 100, 0);
    pointer('pointermove', 100 + TUNABLES.gestures.tapMaxMovePx + 1, 10);
    clock.advance(DELAY + INTERVAL);
    pointer('pointerup', 120, DELAY + INTERVAL);
    pointer('pointerdown', 100, 2000);
    pointer('pointerdown', 500, 2010, 2);
    clock.advance(DELAY + INTERVAL);
    pointer('pointerup', 100, 3000);
    pointer('pointerup', 500, 3000, 2);
    pointer('pointerdown', 500, 4000);
    clock.advance(DELAY + INTERVAL);
    pointer('pointerup', 500, 5000);
    TestBed.inject(UiStore).setTool('pen');
    pointer('pointerdown', 900, 6000);
    clock.advance(DELAY + INTERVAL);
    expect(commands.filter((type) => type === 'Next' || type === 'Previous')).toEqual([]);
  });
});
