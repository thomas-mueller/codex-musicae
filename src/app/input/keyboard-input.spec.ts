import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import type { Command } from './command-bus';
import { commandForKey, commandModifier, KeyboardInput } from './keyboard-input';
import type { CommandModifier, KeyEventLike } from './keyboard-input';
import { HostPlatform } from '../state/host-platform';

const key = (code: string, extra: Partial<KeyEventLike> = {}): KeyEventLike => ({
  code, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, repeat: false, ...extra,
});

describe('commandForKey', () => {
  const table: ReadonlyArray<[keyof typeof TUNABLES.keymap, Command['type']]> = [
    ['next', 'Next'], ['previous', 'Previous'], ['first', 'First'], ['last', 'Last'], ['back', 'Back'],
  ];
  for (const [name, type] of table) {
    for (const id of TUNABLES.keymap[name]) {
      it(`NAV-033 ${id} is ${type}`, () => {
        const shift = id.startsWith('Shift+');
        expect(commandForKey(key(shift ? id.slice('Shift+'.length) : id, { shiftKey: shift }))?.type).toBe(type);
      });
    }
  }

  it('NAV-033 Shift+Space is previous, Space is next', () => {
    expect(commandForKey(key('Space', { shiftKey: true }))?.type).toBe('Previous');
    expect(commandForKey(key('Space'))?.type).toBe('Next');
  });

  it('NAV-003 Ctrl, Alt and Meta chords are ignored', () => {
    expect(commandForKey(key('ArrowRight', { ctrlKey: true }))).toBeNull();
    expect(commandForKey(key('ArrowRight', { altKey: true }))).toBeNull();
    expect(commandForKey(key('ArrowRight', { metaKey: true }))).toBeNull();
  });

  it('NAV-004 NAV-029 repeats of the system are ignored', () => {
    expect(commandForKey(key('PageDown', { repeat: true }))).toBeNull();
  });

  it('NAV-033 unmapped keys give nothing', () => {
    expect(commandForKey(key('KeyA'))).toBeNull();
  });
});

describe('KeyboardInput', () => {
  let commands: Command[];
  let doc: Document;
  let body: HTMLElement;
  beforeEach(() => {
    commands = [];
    TestBed.inject(CommandBus).commands$.subscribe((c) => commands.push(c));
    TestBed.inject(KeyboardInput);
    doc = TestBed.inject(DOCUMENT);
    body = doc.body;
  });

  const press = (target: EventTarget, init: KeyboardEventInit): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  };

  it('NAV-001 NAV-019 a mapped key dispatches its command and prevents the default', () => {
    const event = press(body, { code: 'PageDown' });
    expect(commands).toEqual([{ type: 'Next' }]);
    expect(event.defaultPrevented).toBe(true);
  });

  it('NAV-033 unmapped keys keep their default', () => {
    const event = press(body, { code: 'KeyA' });
    expect(commands).toEqual([]);
    expect(event.defaultPrevented).toBe(false);
  });

  it('NAV-001 text fields keep their keys; a focused slider keeps its arrows only', () => {
    const text = body.appendChild(doc.createElement('input'));
    const range = body.appendChild(doc.createElement('input'));
    range.type = 'range';
    press(text, { code: 'ArrowRight' });
    press(range, { code: 'ArrowRight' });
    expect(commands).toEqual([]);
    press(range, { code: 'PageDown' });
    expect(commands).toEqual([{ type: 'Next' }]);
    text.remove();
    range.remove();
  });

  it('UIX-067 F11 toggles full screen, from a text field too; without a file it stays the browser\'s', () => {
    expect(press(body, { code: 'F11' }).defaultPrevented).toBe(false);
    expect(commands).toEqual([]);
    TestBed.inject(UiStore).hasDocument.set(true);
    const text = body.appendChild(doc.createElement('textarea'));
    expect(press(text, { code: 'F11' }).defaultPrevented).toBe(true);
    expect(press(body, { code: 'F11', repeat: true }).defaultPrevented).toBe(true); // held: no second toggle, no browser one
    expect(commands).toEqual([{ type: 'ToggleFullScreen' }]);
    text.remove();
  });

  it('NAV-036 a key that an overlay has already used does nothing more', () => {
    const menu = body.appendChild(doc.createElement('div'));
    menu.addEventListener('keydown', (event) => event.preventDefault());
    press(menu, { code: 'ArrowDown' });
    press(menu, { code: 'Escape' });
    expect(commands).toEqual([]);
    menu.remove();
  });
});

describe('KeyboardInput and the sidenav', () => {
  function setup() {
    const commands: Command[] = [];
    TestBed.inject(CommandBus).commands$.subscribe((c) => commands.push(c));
    TestBed.inject(KeyboardInput);
    const body = TestBed.inject(DOCUMENT).body;
    const press = (code: string, target: HTMLElement = body): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, code });
      target.dispatchEvent(event);
      return event;
    };
    return { commands, press, body, ui: TestBed.inject(UiStore) };
  }

  /** Only Back is mapped; every other key keeps its default for the controls and for scrolling. */
  function expectOnlyBack({ commands, press }: ReturnType<typeof setup>, target?: HTMLElement): void {
    for (const code of ['Space', 'ArrowDown', 'PageDown', 'Home']) {
      expect(press(code, target).defaultPrevented, code).toBe(false);
    }
    expect(commands).toEqual([]);
    expect(press('Escape', target).defaultPrevented).toBe(true);
    expect(commands).toEqual([{ type: 'Back' }]);
  }

  it('NAV-037 with the focus in the sidenav the keys stay with it', () => {
    const all = setup();
    const sidenav = all.body.appendChild(all.body.ownerDocument.createElement('div'));
    sidenav.setAttribute('data-sidenav', '');
    expectOnlyBack(all, sidenav.appendChild(all.body.ownerDocument.createElement('button')));
    sidenav.remove();
  });

  it('NAV-037 while the sidenav covers the score the keys stay with it', () => {
    const all = setup();
    all.ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx + 100);
    all.ui.toggleSidenav();
    expectOnlyBack(all);
  });
});

describe('commandModifier', () => {
  const platforms: ReadonlyArray<[string, CommandModifier]> = [
    ['MacIntel', 'meta'], ['iPhone', 'meta'], ['iPad', 'meta'], ['iPod', 'meta'],
    ['Win32', 'ctrl'], ['Linux x86_64', 'ctrl'], ['Linux armv8l', 'ctrl'], ['', 'ctrl'],
  ];
  for (const [platform, modifier] of platforms) {
    it(`NAV-033 "${platform}" uses ${modifier}`, () => {
      expect(commandModifier(platform)).toBe(modifier);
    });
  }
});

describe('commandForKey: undo and redo', () => {
  const MAPPINGS = [
    { modifier: 'meta', held: { metaKey: true }, wrong: { ctrlKey: true } },
    { modifier: 'ctrl', held: { ctrlKey: true }, wrong: { metaKey: true } },
  ] as const;

  for (const { modifier, held, wrong } of MAPPINGS) {
    const z = (extra: Partial<KeyEventLike> = {}) => key('KeyZ', { key: 'z', ...extra });

    it(`NAV-033 ${modifier}+Z is undo and ${modifier}+Shift+Z is redo`, () => {
      expect(commandForKey(z(held), modifier)).toEqual({ type: 'Undo' });
      // with Shift held the browser reports the capital letter
      expect(commandForKey(z({ ...held, key: 'Z', shiftKey: true }), modifier)).toEqual({ type: 'Redo' });
    });

    it(`NAV-033 ${modifier}: the other modifier, both, Alt, no modifier, other letters and repeats give nothing`, () => {
      for (const event of [
        z(wrong), z({ ...held, ...wrong }), z({ ...held, altKey: true }), z({ altKey: true }), z(),
        key('KeyY', { key: 'y', ...held }), key('KeyA', { key: 'a', ...held }), key('ArrowRight', { key: 'ArrowRight', ...held }),
        key('Space', { key: ' ', ...held }), z({ ...held, repeat: true }),
      ]) {
        expect(commandForKey(event, modifier), JSON.stringify(event)).toBeNull();
      }
    });
  }

  it('NAV-033 Ctrl with plus or minus zooms and with 0 goes back to fit, by the character typed, with or without Shift', () => {
    for (const [typed, shiftKey, type] of [['+', false, 'ZoomIn'], ['+', true, 'ZoomIn'], ['=', false, 'ZoomIn'], ['-', false, 'ZoomOut'], ['0', false, 'ZoomReset']] as const) {
      expect(commandForKey(key('Minus', { key: typed, shiftKey, ctrlKey: true })), typed).toEqual({ type });
      expect(commandForKey(key('Minus', { key: typed, shiftKey, metaKey: true }), 'meta'), typed).toEqual({ type });
      expect(commandForKey(key('Minus', { key: typed, shiftKey })), typed).toBeNull();
      expect(commandForKey(key('Minus', { key: typed, shiftKey, ctrlKey: true, altKey: true })), typed).toBeNull();
    }
  });

  it('NAV-033 the letter on the key counts, not its position (German layout)', () => {
    expect(commandForKey(key('KeyY', { key: 'z', ctrlKey: true }))).toEqual({ type: 'Undo' });
    expect(commandForKey(key('KeyZ', { key: 'y', ctrlKey: true }))).toBeNull();
  });

  it('NAV-033 a layout without Latin letters uses the position of the key', () => {
    expect(commandForKey(key('KeyZ', { key: '\u044f', ctrlKey: true }))).toEqual({ type: 'Undo' });
    expect(commandForKey(key('KeyZ', { key: '\u042f', ctrlKey: true, shiftKey: true }))).toEqual({ type: 'Redo' });
  });

  it('NAV-033 on a Latin layout, a key that types no basic letter is ignored, wherever it is', () => {
    // `KeyZ` types ";" and ":" on Dvorak; a dead key; Latin letters beyond A to Z
    for (const [typed, shiftKey] of [[';', false], [':', true], ['Dead', false], ['\u00df', false], ['\u00e9', false]] as const) {
      expect(commandForKey(key('KeyZ', { key: typed, shiftKey, ctrlKey: true })), typed).toBeNull();
    }
  });
});

describe('KeyboardInput: undo and redo', () => {
  function setup(platform: string) {
    TestBed.configureTestingModule({ providers: [{ provide: HostPlatform, useValue: { name: platform } }] });
    const commands: Command[] = [];
    TestBed.inject(CommandBus).commands$.subscribe((c) => commands.push(c));
    TestBed.inject(KeyboardInput);
    const body = TestBed.inject(DOCUMENT).body;
    const press = (init: KeyboardEventInit, target: HTMLElement = body): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, code: 'KeyZ', key: 'z', ...init });
      target.dispatchEvent(event);
      return event;
    };
    return { commands, press, body, ui: TestBed.inject(UiStore) };
  }

  it('NAV-033 on macOS the platform decides: Cmd acts, Ctrl keeps its default', () => {
    const { commands, press } = setup('MacIntel');
    expect(press({ ctrlKey: true }).defaultPrevented).toBe(false);
    expect(press({ metaKey: true }).defaultPrevented).toBe(true);
    expect(commands).toEqual([{ type: 'Undo' }]);
  });

  it('NAV-037 the shortcuts act in organization mode only', () => {
    const { commands, press, ui } = setup('Win32');
    ui.hasDocument.set(true);
    for (const [mode, acts] of [['organization', true], ['presentation', false]] as const) {
      ui.setMode(mode);
      commands.length = 0;
      expect(press({ ctrlKey: true }).defaultPrevented, mode).toBe(acts);
      expect(press({ ctrlKey: true, shiftKey: true }).defaultPrevented, mode).toBe(acts);
      expect(commands, mode).toEqual(acts ? [{ type: 'Undo' }, { type: 'Redo' }] : []);
    }
  });

  it('NAV-037 a text field keeps the shortcuts', () => {
    const { commands, press, body } = setup('Win32');
    const fields = [body.appendChild(body.ownerDocument.createElement('input')), body.appendChild(body.ownerDocument.createElement('textarea'))];
    for (const field of fields) {
      expect(press({ ctrlKey: true }, field).defaultPrevented).toBe(false);
      field.remove();
    }
    expect(commands).toEqual([]);
  });
});
