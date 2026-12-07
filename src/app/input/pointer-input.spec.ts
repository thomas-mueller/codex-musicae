import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { attachSlide } from '../../testing/draw-surface';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { CommandBus } from './command-bus';
import { CursorInput } from './cursor-input';
import { InkInput } from './ink-input';
import type { Command } from './command-bus';
import { PointerStage } from './pointer-input';
import { MoveInput } from './move-input';
import { StampInput } from './stamp-input';
import { TextInput } from './text-input';
import { StylusStore } from '../state/stylus.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { UiStore } from '../state/ui.store';
import type { Mode } from '../state/ui.store';

const WIDTH = 1000;
const HEIGHT = 600;
const SWIPE_DX = 0.2 * WIDTH;
const SWIPE_MS = 150;
const SLOW_MS = 1000;

@Component({ selector: 'app-host', imports: [PointerStage], template: '<div appPointerStage class="stage"></div>' })
class Host {}

describe('PointerStage', () => {
  let fixture: ComponentFixture<Host>;
  let stage: HTMLElement;
  let ui: UiStore;
  let commands: Command[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestPorts() });
    ui = TestBed.inject(UiStore);
    ui.setMode('annotation'); // the app opens in organization mode
    commands = [];
    TestBed.inject(CommandBus).commands$.subscribe((c) => commands.push(c));
    fixture = TestBed.createComponent(Host);
    stage = fixture.nativeElement.querySelector('.stage') as HTMLElement;
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 0, y: 0 }) as DOMRect;
    stage.setPointerCapture = vi.fn();
  });

  function fire(type: string, id: number, x: number, y: number, t: number, pointerType = 'mouse', button = 0): void {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'timeStamp', { value: t });
    Object.assign(event, { pointerId: id, pointerType, button, clientX: x, clientY: y });
    stage.dispatchEvent(event);
  }

  const tap = (x: number, pointerType = 'mouse'): void => {
    fire('pointerdown', 1, x, 300, 0, pointerType);
    fire('pointerup', 1, x, 300, 100, pointerType);
  };
  const drag = (dx: number, dy = 0, ms = SWIPE_MS, pointerType = 'mouse'): void => {
    const start = WIDTH / 2;
    fire('pointerdown', 1, start, 300, 0, pointerType);
    fire('pointermove', 1, start + dx / 2, 300 + dy / 2, ms / 2, pointerType);
    fire('pointerup', 1, start + dx, 300 + dy, ms, pointerType);
  };
  const types = (): string[] => commands.map((c) => c.type);
  const setMode = (mode: Mode): void => {
    ui.hasDocument.set(true);
    ui.setMode(mode);
  };

  it('NAV-006 NAV-007 taps in the left, center and right zones are previous, toggle mode and next', () => {
    tap(0.1 * WIDTH);
    tap(0.5 * WIDTH);
    tap(0.9 * WIDTH);
    expect(types()).toEqual(['Previous', 'ToggleMode', 'Next']);
  });

  it('NAV-007 touch taps work like mouse clicks', () => {
    tap(0.9 * WIDTH, 'touch');
    expect(types()).toEqual(['Next']);
  });

  it('NAV-008 swipes turn slides in annotation mode without a tool', () => {
    drag(-SWIPE_DX);
    drag(SWIPE_DX);
    expect(types()).toEqual(['Next', 'Previous']);
  });

  it('NAV-008 swipes turn slides in presentation mode', () => {
    setMode('presentation');
    drag(-SWIPE_DX);
    expect(types()).toEqual(['Next']);
  });

  it('NAV-010 vertical, short and slow drags do nothing', () => {
    drag(0, SWIPE_DX);
    drag(0.05 * WIDTH);
    drag(-SWIPE_DX, 0, SLOW_MS);
    expect(commands).toEqual([]);
  });

  it('ANN-008 NAV-009 with a tool active a pointer neither taps nor swipes', () => {
    ui.hasDocument.set(true);
    ui.setTool('pen');
    tap(0.9 * WIDTH);
    drag(-SWIPE_DX);
    expect(commands).toEqual([]);
  });

  it('NAV-009 organization mode never navigates by pointer and keeps native scrolling', () => {
    setMode('organization');
    tap(0.9 * WIDTH);
    drag(-SWIPE_DX);
    fixture.detectChanges();
    expect(commands).toEqual([]);
    expect(stage.style.touchAction).toBe('pan-x pan-y');
  });

  it('ANN-062 with a drawing tool the stage takes over touch handling in organization mode too', () => {
    setMode('organization');
    ui.hasDocument.set(true);
    ui.setTool('pen');
    fixture.detectChanges();
    expect(stage.style.touchAction).toBe('none');
  });

  it('NAV-009 annotation and presentation take over touch handling', () => {
    fixture.detectChanges();
    expect(stage.style.touchAction).toBe('none');
  });

  it('ANN-046 the stage hides the pointer for the pencil and the circle, shows a crosshair for a thin highlighter and reports mouse and pen only', () => {
    const nav = TestBed.inject(SlideNavStore);
    const scale = signal(1);
    Object.defineProperty(nav, 'displayScale', { value: scale });
    attachSlide({ composition: () => null });
    const positions: unknown[] = [];
    TestBed.inject(CursorInput).attach({ cursorAt: (p) => positions.push(p) });
    ui.hasDocument.set(true);
    fixture.detectChanges();
    expect(stage.style.cursor).toBe('');
    ui.setTool('pen');
    fixture.detectChanges();
    expect(stage.style.cursor).toBe('none'); // the pencil, however thin
    ui.setTool('highlighter');
    fixture.detectChanges();
    expect(stage.style.cursor).toBe('none');
    scale.set(0.2);
    fixture.detectChanges();
    expect(stage.style.cursor).toBe('crosshair');
    ui.setTool('eraser');
    fixture.detectChanges();
    expect(stage.style.cursor).toBe('');
    fire('pointermove', 1, 100, 200, 0);
    fire('pointermove', 2, 100, 200, 5, 'touch');
    fire('pointerleave', 1, 100, 200, 10);
    expect(positions).toEqual([{ x: 100, y: 200 }, null, null]);
  });

  it('NAV-009 a tap while a popup is open is ignored', () => {
    ui.openPopup('info');
    tap(0.9 * WIDTH);
    expect(commands).toEqual([]);
  });

  it('NAV-009 a second pointer cancels the single-pointer gesture', () => {
    fire('pointerdown', 1, 900, 300, 0);
    fire('pointerdown', 2, 100, 300, 10);
    fire('pointerup', 2, 100, 300, 50);
    fire('pointerup', 1, 900, 300, 60);
    expect(commands).toEqual([]);
  });

  it('NAV-007 pointercancel drops the track; the right button is ignored', () => {
    fire('pointerdown', 1, 900, 300, 0);
    fire('pointercancel', 1, 900, 300, 10);
    fire('pointerup', 1, 900, 300, 20);
    fire('pointerdown', 3, 900, 300, 30, 'mouse', 2);
    fire('pointerup', 3, 900, 300, 40, 'mouse', 2);
    expect(commands).toEqual([]);
  });

  it('NAV-007 the tap duration limit applies', () => {
    fire('pointerdown', 1, 900, 300, 0);
    fire('pointerup', 1, 900, 300, TUNABLES.gestures.tapMaxDurationMs + 1);
    expect(commands).toEqual([]);
  });

  describe('pinch, pan and double tap', () => {
    const touch = 'touch';
    const zoomView = (zoom: number): void => {
      Object.defineProperty(TestBed.inject(SlideNavStore), 'view', { value: () => ({ zoom, panX: 0, panY: 0 }) });
    };

    it('NAV-034 ANN-018 two pointers pan by the midpoint movement and zoom by the distance ratio around the midpoint', () => {
      fire('pointerdown', 1, 400, 300, 0, touch);
      fire('pointerdown', 2, 600, 300, 5, touch);
      fire('pointermove', 2, 700, 300, 10, touch);
      fire('pointermove', 2, 800, 300, 15, touch);
      expect(commands).toEqual([
        { type: 'Pinch', dx: 50, dy: 0, factor: 300 / 200, anchor: { x: 550, y: 300 } },
        { type: 'Pinch', dx: 50, dy: 0, factor: 400 / 300, anchor: { x: 600, y: 300 } },
      ]);
    });

    it('NAV-028 in organization mode two pointers pan and zoom', () => {
      setMode('organization');
      fire('pointerdown', 1, 400, 300, 0, touch);
      fire('pointerdown', 2, 600, 300, 5, touch);
      fire('pointermove', 2, 600, 400, 10, touch);
      expect(commands[0]).toMatchObject({ type: 'Pinch', dx: 0, dy: 50 });
      expect(types()).toEqual(['Pinch']);
    });

    it('NAV-034 lifting one of three fingers does not make the view jump', () => {
      fire('pointerdown', 1, 400, 300, 0, touch);
      fire('pointerdown', 2, 600, 300, 5, touch);
      fire('pointerdown', 3, 800, 300, 10, touch);
      fire('pointerup', 1, 400, 300, 15, touch);
      fire('pointermove', 3, 800, 300, 20, touch);
      expect(commands).toEqual([{ type: 'Pinch', dx: 0, dy: 0, factor: 1, anchor: { x: 700, y: 300 } }]);
    });

    it('NAV-028 the browser may not scroll with two touches in organization mode, and may with one', () => {
      const scrollCancelled = (touches: number): boolean => {
        const event = new Event('touchmove', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'touches', { value: { length: touches } });
        stage.dispatchEvent(event);
        return event.defaultPrevented;
      };
      setMode('organization');
      expect(scrollCancelled(1)).toBe(false);
      expect(scrollCancelled(2)).toBe(true);
      setMode('annotation');
      expect(scrollCancelled(2)).toBe(false); // `touch-action: none` already stops the browser there
    });

    it('NAV-034 lifting a finger ends the pinch and the remaining finger does not tap or pan', () => {
      fire('pointerdown', 1, 400, 300, 0, touch);
      fire('pointerdown', 2, 600, 300, 5, touch);
      fire('pointerup', 2, 600, 300, 10, touch);
      fire('pointermove', 1, 100, 300, 20, touch);
      fire('pointerup', 1, 100, 300, 30, touch);
      expect(commands).toEqual([]);
    });

    it('NAV-034 a zoomed one-finger drag pans by the pointer deltas and does not swipe', () => {
      zoomView(2);
      fire('pointerdown', 1, 500, 300, 0, touch);
      fire('pointermove', 1, 450, 320, 50, touch);
      fire('pointermove', 1, 400, 330, 100, touch);
      fire('pointerup', 1, 400, 330, 120, touch);
      expect(commands).toEqual([
        { type: 'Pan', dx: -50, dy: 20 },
        { type: 'Pan', dx: -50, dy: 10 },
      ]);
    });

    it('NAV-034 organization pointers never pan (native scrolling)', () => {
      setMode('organization');
      fire('pointerdown', 1, 500, 300, 0, touch);
      fire('pointermove', 1, 450, 320, 50, touch);
      fire('pointerup', 1, 450, 320, 60, touch);
      expect(commands).toEqual([]);
    });

    it('NAV-016 two quick taps close together in organization mode zoom once', () => {
      setMode('organization');
      tap(500);
      fire('pointerdown', 1, 505, 300, 200);
      fire('pointerup', 1, 505, 300, 250);
      expect(commands).toEqual([{ type: 'DoubleTapZoom', anchor: { x: 505, y: 300 } }]);
      fire('pointerdown', 1, 505, 300, 300);
      fire('pointerup', 1, 505, 300, 350);
      expect(commands).toHaveLength(1); // the pair is used up
    });

    it('NAV-016 taps too late or too far apart do not zoom', () => {
      setMode('organization');
      tap(500);
      fire('pointerdown', 1, 500, 300, 100 + TUNABLES.gestures.doubleTapMaxIntervalMs + 1);
      fire('pointerup', 1, 500, 300, 100 + TUNABLES.gestures.doubleTapMaxIntervalMs + 50);
      fire('pointerdown', 1, 500 + TUNABLES.gestures.doubleTapMaxDistancePx + 5, 300, 1000);
      fire('pointerup', 1, 500 + TUNABLES.gestures.doubleTapMaxDistancePx + 5, 300, 1050);
      expect(commands).toEqual([]);
    });

    it('NAV-016 taps on a target of a tool are not double taps', () => {
      setMode('organization');
      const target = stage.appendChild(stage.ownerDocument.createElement('div'));
      target.setAttribute('data-tool-layer', '');
      const tapTarget = (t: number): void => {
        for (const type of ['pointerdown', 'pointerup']) {
          const event = new Event(type, { bubbles: true });
          Object.defineProperty(event, 'timeStamp', { value: t });
          Object.assign(event, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 500, clientY: 300 });
          target.dispatchEvent(event);
          t += 10;
        }
      };
      tapTarget(0);
      tapTarget(100);
      expect(commands).toEqual([]);
    });

    it('NAV-016 a double tap in annotation mode only taps', () => {
      tap(0.9 * WIDTH);
      fire('pointerdown', 1, 0.9 * WIDTH, 300, 150);
      fire('pointerup', 1, 0.9 * WIDTH, 300, 250);
      expect(types()).toEqual(['Next', 'Next']);
    });
  });

  it('ANN-032 a tap with the stamp tool is decided on release; a drag or a second finger places nothing', () => {
    const taps = vi.spyOn(TestBed.inject(StampInput), 'tap').mockImplementation(() => undefined);
    setMode('annotation');
    ui.setTool('stamp');
    drag(SWIPE_DX);
    fire('pointerdown', 1, 100, 300, 0, 'touch');
    fire('pointerdown', 2, 200, 300, 10, 'touch');
    fire('pointerup', 1, 100, 300, 50, 'touch');
    fire('pointerup', 2, 200, 300, 60, 'touch');
    expect(taps).not.toHaveBeenCalled();
    tap(100);
    expect(taps).toHaveBeenCalledTimes(1);
  });

  it('ANN-052 on a text or stamp a drag moves it and a tap is still a tap; a second finger cancels the drag', () => {
    const mover = TestBed.inject(MoveInput);
    vi.spyOn(mover, 'press').mockReturnValue(true);
    const start = vi.spyOn(mover, 'start').mockImplementation(() => undefined);
    const move = vi.spyOn(mover, 'drag').mockImplementation(() => undefined);
    const release = vi.spyOn(mover, 'release').mockImplementation(() => undefined);
    const cancel = vi.spyOn(mover, 'cancel').mockImplementation(() => undefined);
    const taps = vi.spyOn(TestBed.inject(StampInput), 'tap').mockImplementation(() => undefined);
    setMode('annotation');
    ui.setTool('stamp');
    tap(100);
    expect(taps).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    drag(SWIPE_DX);
    expect(start).toHaveBeenCalledTimes(1);
    expect(move).toHaveBeenCalled();
    expect(release).toHaveBeenCalledTimes(1);
    expect(taps).toHaveBeenCalledTimes(1);
    release.mockClear();
    fire('pointerdown', 1, 100, 300, 0, 'touch');
    fire('pointermove', 1, 300, 300, 10, 'touch');
    cancel.mockClear();
    fire('pointerdown', 2, 200, 300, 20, 'touch');
    expect(cancel).toHaveBeenCalled();
    fire('pointerup', 1, 300, 300, 30, 'touch');
    fire('pointerup', 2, 200, 300, 40, 'touch');
    expect(release).not.toHaveBeenCalled();
  });

  it('ANN-052 ANN-054 the mover has the move cursor and a tap does nothing; so has the stamp tool where it would overlap', () => {
    const mover = TestBed.inject(MoveInput);
    vi.spyOn(mover, 'press').mockReturnValue(true);
    const release = vi.spyOn(mover, 'release').mockImplementation(() => undefined);
    const taps = vi.spyOn(TestBed.inject(StampInput), 'tap').mockImplementation(() => undefined);
    setMode('annotation');
    ui.setTool('mover');
    tap(100);
    fixture.detectChanges();
    expect(stage.style.cursor).toBe('move');
    expect(release).not.toHaveBeenCalled();
    expect(taps).not.toHaveBeenCalled();
    ui.setTool('stamp');
    const overlap = vi.spyOn(mover, 'overlapsStamp').mockReturnValue(true);
    fire('pointermove', 1, 100, 300, 0);
    fixture.detectChanges();
    expect(stage.style.cursor).toBe('move');
    overlap.mockReturnValue(false);
    fire('pointermove', 1, 120, 300, 10);
    fixture.detectChanges();
    expect(stage.style.cursor).not.toBe('move');
  });

  it('ANN-040 the text tool has the text cursor, and pointers on its input are none of the stage', () => {
    const taps = vi.spyOn(TestBed.inject(TextInput), 'tap').mockImplementation(() => undefined);
    setMode('annotation');
    ui.setTool('text');
    fixture.detectChanges();
    expect(stage.style.cursor).toBe('text');
    const field = stage.ownerDocument.createElement('textarea');
    field.setAttribute('data-text-editor', '');
    stage.appendChild(field);
    for (const type of ['pointerdown', 'pointerup']) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, { pointerId: 9, pointerType: 'mouse', button: 0, clientX: 100, clientY: 300 });
      field.dispatchEvent(event);
    }
    expect(taps).not.toHaveBeenCalled();
  });

  describe('text tool', () => {
    let taps: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      taps = vi.spyOn(TestBed.inject(TextInput), 'tap').mockImplementation(() => undefined);
      setMode('annotation');
      ui.setTool('text');
    });

    it('ANN-040 a tap is decided on release and is no navigation', () => {
      fire('pointerdown', 1, 100, 300, 0);
      expect(taps).not.toHaveBeenCalled();
      fire('pointerup', 1, 100, 300, 100);
      expect(taps).toHaveBeenCalledTimes(1);
      expect(types()).toEqual([]);
    });

    it('ANN-040 a drag, a second finger or a cancelled pointer is no tap', () => {
      drag(SWIPE_DX);
      fire('pointerdown', 1, 100, 300, 0, 'touch');
      fire('pointerdown', 2, 200, 300, 10, 'touch');
      fire('pointerup', 1, 100, 300, 50, 'touch');
      fire('pointerup', 2, 200, 300, 60, 'touch');
      fire('pointerdown', 3, 100, 300, 70);
      fire('pointercancel', 3, 100, 300, 80);
      fire('pointerup', 3, 100, 300, 90);
      expect(taps).not.toHaveBeenCalled();
    });
  });
});

describe('PointerStage drawing (M14 S3)', () => {
  let stage: HTMLElement;
  let ink: { begin: ReturnType<typeof vi.fn>; move: ReturnType<typeof vi.fn>; end: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
  let commands: Command[];

  function setup(begins = true): void {
    ink = { begin: vi.fn(() => begins), move: vi.fn(), end: vi.fn(), cancel: vi.fn() };
    TestBed.configureTestingModule({ providers: [provideTestPorts(), { provide: InkInput, useValue: ink }] });
    const ui = TestBed.inject(UiStore);
    ui.setMode('annotation'); // the app opens in organization mode
    ui.hasDocument.set(true);
    ui.setTool('pen');
    commands = [];
    TestBed.inject(CommandBus).commands$.subscribe((c) => commands.push(c));
    const fixture = TestBed.createComponent(Host);
    stage = fixture.nativeElement.querySelector('.stage') as HTMLElement;
    stage.getBoundingClientRect = () => ({ left: 10, top: 20, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 10, y: 20 }) as DOMRect;
    stage.setPointerCapture = vi.fn();
  }

  function fire(type: string, id: number, x: number, y: number, extra: object = {}): void {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, { pointerId: id, pointerType: 'mouse', button: 0, clientX: x, clientY: y }, extra);
    stage.dispatchEvent(event);
  }

  it('ANN-008 one pointer with a tool draws: down begins a stroke at the client position, moves feed it, up ends it', () => {
    setup();
    fire('pointerdown', 1, 100, 200);
    expect(ink.begin).toHaveBeenCalledWith({ x: 100, y: 200 }, expect.objectContaining({ x: 10, y: 20, width: WIDTH, height: HEIGHT }));
    expect(stage.setPointerCapture).toHaveBeenCalledWith(1);
    fire('pointermove', 1, 110, 210);
    expect(ink.move).toHaveBeenCalledWith([{ x: 110, y: 210 }]);
    fire('pointerup', 1, 120, 220);
    expect(ink.end).toHaveBeenCalledTimes(1);
  });

  it('ANN-008 tap zones and swipes are off while a tool is active: nothing is dispatched', () => {
    setup();
    fire('pointerdown', 1, 0.9 * WIDTH, 300);
    fire('pointermove', 1, 0.5 * WIDTH, 300);
    fire('pointerup', 1, 0.1 * WIDTH, 300);
    expect(commands).toEqual([]);
  });

  it('ANN-011 all coalesced events of a move are used, in order', () => {
    setup();
    fire('pointerdown', 1, 100, 200);
    const coalesced = [{ clientX: 101, clientY: 201 }, { clientX: 102, clientY: 202 }, { clientX: 103, clientY: 203 }];
    fire('pointermove', 1, 103, 203, { getCoalescedEvents: () => coalesced });
    expect(ink.move).toHaveBeenCalledWith([{ x: 101, y: 201 }, { x: 102, y: 202 }, { x: 103, y: 203 }]);
  });

  it('ANN-011 without coalesced events (or an empty list) the event itself is used', () => {
    setup();
    fire('pointerdown', 1, 100, 200);
    fire('pointermove', 1, 105, 205, { getCoalescedEvents: () => [] });
    expect(ink.move).toHaveBeenCalledWith([{ x: 105, y: 205 }]);
  });

  it('ANN-008 a second pointer discards the stroke and turns into a pinch', () => {
    setup();
    fire('pointerdown', 1, 100, 200);
    fire('pointerdown', 2, 300, 200);
    expect(ink.cancel).toHaveBeenCalledTimes(1);
    fire('pointermove', 1, 90, 200);
    fire('pointerup', 1, 90, 200);
    expect(ink.move).not.toHaveBeenCalled();
    expect(ink.end).not.toHaveBeenCalled();
  });

  it('ANN-011 pointercancel discards the stroke', () => {
    setup();
    fire('pointerdown', 1, 100, 200);
    fire('pointercancel', 1, 100, 200);
    fire('pointerup', 1, 100, 200);
    expect(ink.cancel).toHaveBeenCalledTimes(1);
    expect(ink.end).not.toHaveBeenCalled();
  });

  it('ANN-010 a gesture the ink input refuses is ignored for its whole length', () => {
    setup(false);
    fire('pointerdown', 1, 100, 200);
    fire('pointermove', 1, 110, 210);
    fire('pointerup', 1, 110, 210);
    expect(stage.setPointerCapture).not.toHaveBeenCalled();
    expect(ink.move).not.toHaveBeenCalled();
    expect(ink.end).not.toHaveBeenCalled();
    expect(commands).toEqual([]);
  });

  it.each(['mouse', 'touch', 'pen'])('ANN-030 a %s gesture that begins while a popup is open draws nothing, also after the popup has closed under it', (pointerType) => {
    setup();
    const ui = TestBed.inject(UiStore);
    ui.setMode('annotation'); // the app opens in organization mode
    ui.openPopup('toolSettings');
    fire('pointerdown', 1, 100, 200, { pointerType });
    ui.closePopup(); // the popup host closes it after the stage has seen the press
    fire('pointermove', 1, 300, 200, { pointerType, buttons: 1 });
    fire('pointerup', 1, 300, 200, { pointerType });
    expect(ink.begin).not.toHaveBeenCalled();
    expect(ink.move).not.toHaveBeenCalled();
    expect(commands).toEqual([]);
  });

  it.each(['mouse', 'touch', 'pen'])('ANN-029 the first %s press after a closed popup and after a change of tool, color or thickness draws', async (pointerType) => {
    setup();
    const ui = TestBed.inject(UiStore);
    ui.setMode('annotation'); // the app opens in organization mode
    const settings = TestBed.inject(ToolSettingsStore);
    let id = 0;
    const draws = (): boolean => {
      ink.begin.mockClear();
      // far enough apart in time for no palm rule to apply
      id += 1;
      fire('pointerdown', id, 100, 200, { pointerType });
      fire('pointerup', id, 100, 200, { pointerType });
      return ink.begin.mock.calls.length === 1;
    };
    ui.openPopup('toolSettings');
    fire('pointerdown', 99, 100, 200, { pointerType });
    ui.closePopup();
    fire('pointerup', 99, 100, 200, { pointerType });
    expect(draws()).toBe(true);
    ui.setTool('highlighter');
    expect(draws()).toBe(true);
    await settings.setColor('highlighter', settings.palette('highlighter')[1]!);
    expect(draws()).toBe(true);
    await settings.stepWidth('highlighter', 1);
    expect(draws()).toBe(true);
    await settings.setPaletteColor('highlighter', 0, '#123456');
    expect(draws()).toBe(true);
  });

  describe('pen tracking', () => {
    let stylus: StylusStore;

    function firePen(type: string, t: number, extra: object = {}, pointerType = 'pen'): void {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'timeStamp', { value: t });
      Object.assign(event, { pointerId: 7, pointerType, button: 0, buttons: 0, clientX: 100, clientY: 200 }, extra);
      stage.dispatchEvent(event);
    }

    beforeEach(() => {
      setup();
      stylus = TestBed.inject(StylusStore);
    });

    it('STY-004 pen events produce the expected pen state', () => {
      firePen('pointermove', 10);
      expect(stylus.penNow()).toEqual({ active: true, lastT: 10 });
      firePen('pointerleave', 20);
      expect(stylus.penNow()).toEqual({ active: false, lastT: 20 });
      firePen('pointerdown', 30, { buttons: 1 });
      firePen('pointermove', 40, { buttons: 1 });
      expect(stylus.penNow()).toEqual({ active: true, lastT: 40 });
      firePen('pointerup', 50);
      expect(stylus.penNow()).toEqual({ active: false, lastT: 50 });
      firePen('pointerdown', 60, { buttons: 1 });
      firePen('pointercancel', 70);
      expect(stylus.penNow()).toEqual({ active: false, lastT: 70 });
      firePen('pointerout', 80);
      expect(stylus.penNow()).toEqual({ active: false, lastT: 80 });
    });

    const touch = (type: string, t: number, x = 900, id = 1): void => firePen(type, t, { pointerId: id, clientX: x, clientY: 300 }, 'touch');

    it('ANN-018 pen, touch and mouse all draw, also after a pen was used', () => {
      touch('pointerdown', 1000);
      touch('pointerup', 1100);
      firePen('pointerdown', 2000, { buttons: 1 });
      firePen('pointerup', 2100);
      firePen('pointerleave', 2200);
      firePen('pointerdown', 3000, { buttons: 1 }, 'mouse');
      firePen('pointerup', 3100, {}, 'mouse');
      touch('pointerdown', 4000, 700);
      touch('pointermove', 4075, 500);
      touch('pointerup', 4150, 300);
      expect(ink.begin).toHaveBeenCalledTimes(4);
      expect(ink.end).toHaveBeenCalledTimes(4);
      expect(commands).toEqual([]);
    });

    it('ANN-018 two touches pinch while the pen tool is active', () => {
      touch('pointerdown', 2000, 400, 1);
      touch('pointerdown', 2000, 600, 2);
      touch('pointermove', 2050, 800, 2);
      expect(commands.map((c) => c.type)).toEqual(['Pinch']);
      expect(ink.cancel).toHaveBeenCalledTimes(1);
      expect(ink.move).not.toHaveBeenCalled();
    });

    it('STY-004 a touch is ignored while the pen hovers and within the grace period after it, then accepted', () => {
      firePen('pointermove', 1000);
      touch('pointerdown', 1050);
      touch('pointermove', 1060, 500);
      touch('pointerup', 1070, 500);
      firePen('pointerleave', 1100);
      touch('pointerdown', 1100 + TUNABLES.stylus.palmRejectionGraceMs);
      touch('pointerup', 1200 + TUNABLES.stylus.palmRejectionGraceMs);
      expect(commands).toEqual([]);
      expect(ink.begin).not.toHaveBeenCalled();
      touch('pointerdown', 1101 + TUNABLES.stylus.palmRejectionGraceMs);
      touch('pointerup', 1150 + TUNABLES.stylus.palmRejectionGraceMs);
      expect(ink.begin).toHaveBeenCalledTimes(1);
    });

    it('STY-004 an ignored palm neither cancels a pen stroke nor makes a pinch', () => {
      firePen('pointerdown', 1000, { buttons: 1 });
      touch('pointerdown', 1010, 300, 2);
      touch('pointermove', 1020, 600, 2);
      firePen('pointermove', 1030, { buttons: 1 });
      expect(ink.cancel).not.toHaveBeenCalled();
      expect(ink.move).toHaveBeenCalled();
      expect(commands).toEqual([]);
    });

    it('STY-004 a touch that has barely moved is cancelled when the pen arrives, a moved one is kept', () => {
      touch('pointerdown', 1000);
      firePen('pointermove', 1010);
      expect(ink.cancel).toHaveBeenCalledTimes(1);
      touch('pointerup', 1015);
      firePen('pointerleave', 1020);
      touch('pointerdown', 2000);
      touch('pointermove', 2010, 900 + 5 * TUNABLES.gestures.tapMaxMovePx);
      firePen('pointermove', 2020);
      expect(ink.cancel).toHaveBeenCalledTimes(1);
    });

    it('STY-004 touch events do not change the pen state', () => {
      firePen('pointerdown', 5, {}, 'touch');
      expect(stylus.penNow()).toEqual({ active: false, lastT: -1e12 });
    });
  });
});
