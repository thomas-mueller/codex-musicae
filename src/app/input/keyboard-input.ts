import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { HeldStep } from '../state/held-step';
import { HostPlatform } from '../state/host-platform';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import type { Command } from './command-bus';

/** The parts of a `KeyboardEvent` the mapping looks at. */
export interface KeyEventLike {
  readonly code: string;
  /** The character the keyboard layout gives the key; only the shortcuts look at it. */
  readonly key?: string;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
  readonly repeat: boolean;
}

const COMMAND_OF: ReadonlyArray<readonly [keyof typeof TUNABLES.keymap, Command]> = [
  ['next', { type: 'Next' }],
  ['previous', { type: 'Previous' }],
  ['first', { type: 'First' }],
  ['last', { type: 'Last' }],
  ['back', { type: 'Back' }],
  ['stepBack', { type: 'StepBack' }],
  ['fullScreen', { type: 'ToggleFullScreen' }],
];

const HISTORY_COMMAND_OF: ReadonlyArray<readonly ['undo' | 'redo', Command]> = [
  ['undo', { type: 'Undo' }],
  ['redo', { type: 'Redo' }],
];

const ZOOM_COMMAND_OF: ReadonlyArray<readonly ['zoomIn' | 'zoomOut' | 'zoomReset', Command]> = [
  ['zoomIn', { type: 'ZoomIn' }],
  ['zoomOut', { type: 'ZoomOut' }],
  ['zoomReset', { type: 'ZoomReset' }],
];

/** The modifier of the shortcuts: Cmd on macOS and iOS, Ctrl elsewhere. */
export type CommandModifier = 'meta' | 'ctrl';

/** NAV-033: from the name the platform gives itself. */
export function commandModifier(platform: string): CommandModifier {
  return TUNABLES.platforms.appleNamePrefixes.some((prefix) => platform.startsWith(prefix)) ? 'meta' : 'ctrl';
}

/**
 * NAV-001..NAV-004, NAV-019, NAV-033: key id is `Shift+` plus `event.code`. Chords with Ctrl, Alt or Meta are ignored, except
 * the undo, redo and zoom shortcuts; the key repeats of the system are ignored (NAV-029 times its own).
 */
export function commandForKey(event: KeyEventLike, modifier: CommandModifier = 'ctrl'): Command | null {
  if (event.repeat) {
    return null;
  }
  if (event.ctrlKey || event.altKey || event.metaKey) {
    return shortcutForKey(event, modifier);
  }
  const id = (event.shiftKey ? 'Shift+' : '') + event.code;
  for (const [name, command] of COMMAND_OF) {
    if ((TUNABLES.keymap[name] as readonly string[]).includes(id)) {
      return command;
    }
  }
  return null;
}

/**
 * NAV-033: the command modifier alone. Alt rules it out, and so AltGr (Ctrl+Alt). Zoom goes by the character typed, Shift
 * or not; undo and redo by the letter, with Shift for redo.
 */
function shortcutForKey(event: KeyEventLike, modifier: CommandModifier): Command | null {
  const [held, other] = modifier === 'meta' ? [event.metaKey, event.ctrlKey] : [event.ctrlKey, event.metaKey];
  if (!held || other || event.altKey) {
    return null;
  }
  const zoom = ZOOM_COMMAND_OF.find(([name]) => (TUNABLES.keymap[name] as readonly string[]).includes(event.key ?? ''));
  if (zoom) {
    return zoom[1];
  }
  const letter = shortcutLetter(event);
  if (letter === null) {
    return null;
  }
  const id = (event.shiftKey ? 'Shift+' : '') + letter;
  return HISTORY_COMMAND_OF.find(([name]) => (TUNABLES.keymap[name] as readonly string[]).includes(id))?.[1] ?? null;
}

/**
 * The letter printed on the key, so that the shortcut follows the layout (on a German keyboard `KeyZ` is the key labelled Y).
 * A key that types a letter of another script (a layout without Latin letters) counts by its position. Every other key
 * (punctuation, a dead key, a Latin letter beyond A to Z) is no shortcut.
 */
function shortcutLetter({ key = '', code }: KeyEventLike): string | null {
  if (/^[a-z]$/i.test(key)) {
    return key.toLowerCase();
  }
  const otherScript = /^\p{L}$/u.test(key) && !/\p{Script=Latin}/u.test(key);
  return otherScript && /^Key[A-Z]$/.test(code) ? code.slice('Key'.length).toLowerCase() : null;
}

/** Text fields keep every key; a focused slider keeps its arrow keys. */
function isTypingTarget(target: EventTarget | null, code: string): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target instanceof HTMLTextAreaElement || target.isContentEditable) {
    return true;
  }
  if (target instanceof HTMLInputElement) {
    return target.type === 'range' ? code.startsWith('Arrow') : true;
  }
  return false;
}

/**
 * One `keydown` listener on the document turns pedal and keyboard keys into commands. NAV-029: a held next or previous key
 * repeats until it is released, another key is pressed or the window loses the focus.
 */
@Injectable({ providedIn: 'root' })
export class KeyboardInput {
  private readonly bus = inject(CommandBus);
  private readonly ui = inject(UiStore);
  private readonly modifier = commandModifier(inject(HostPlatform).name);
  private readonly held = inject(HeldStep);
  private holding: { readonly code: string; readonly stop: () => void } | null = null;

  constructor() {
    const doc = inject(DOCUMENT);
    const view = doc.defaultView;
    const down = (event: KeyboardEvent): void => this.onKeydown(event);
    const up = (event: KeyboardEvent): void => this.release(event.code);
    const blur = (): void => this.release();
    doc.addEventListener('keydown', down);
    doc.addEventListener('keyup', up);
    view?.addEventListener('blur', blur);
    inject(DestroyRef).onDestroy(() => {
      doc.removeEventListener('keydown', down);
      doc.removeEventListener('keyup', up);
      view?.removeEventListener('blur', blur);
      this.release();
    });
  }

  private onKeydown(event: KeyboardEvent): void {
    const { code, key, shiftKey, ctrlKey, altKey, metaKey, repeat } = event;
    // An open overlay that used the key (menu, sheet, dialog) has prevented its default; one press does one thing (NAV-036).
    // UIX-067: the full screen key types nothing, so it works in a text field too.
    if (event.defaultPrevented || (isTypingTarget(event.target, code) && !(TUNABLES.keymap.fullScreen as readonly string[]).includes(code))) {
      return;
    }
    const command = commandForKey({ code, key, shiftKey, ctrlKey, altKey, metaKey, repeat: false }, this.modifier);
    if (!repeat) {
      this.release();
    }
    if (command === null || !this.acts(command, event.target)) {
      return;
    }
    const direction = command.type === 'Next' ? 1 : command.type === 'Previous' ? -1 : null;
    // A repeat of the system does nothing, but its default action (scrolling the pages) must not happen either. A held zoom
    // shortcut goes on zooming, as in other viewers, and never zooms the browser's page.
    if (repeat && !ZOOM_COMMAND_OF.some(([, zoom]) => zoom.type === command.type)) {
      if (direction !== null || command.type === 'ToggleFullScreen') {
        event.preventDefault();
      }
      return;
    }
    event.preventDefault();
    this.bus.dispatch(command);
    if (direction !== null) {
      this.holding = { code, stop: this.held.hold(direction, () => this.bus.dispatch(command), TUNABLES.layout.longPressMs) };
    }
  }

  /** Ends the repetition of the key `code`, or of whichever key is held. */
  private release(code?: string): void {
    if (this.holding !== null && (code === undefined || code === this.holding.code)) {
      this.holding.stop();
      this.holding = null;
    }
  }

  private acts(command: Command, target: EventTarget | null): boolean {
    // UIX-067: wherever the focus is; without a file to show, the key stays the browser's.
    if (command.type === 'ToggleFullScreen') {
      return this.ui.hasDocument();
    }
    // NAV-037: with the focus in the sidenav, or while it covers the score, the keys stay with its controls and scrolling.
    if (command.type !== 'Back' && (this.ui.sidenavCovers() || (target instanceof Element && target.closest('[data-sidenav]') !== null))) {
      return false;
    }
    // NAV-037: the shortcuts belong to the two editing modes.
    return (command.type !== 'Undo' && command.type !== 'Redo') || this.ui.mode() !== 'presentation';
  }
}
