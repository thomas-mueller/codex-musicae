import { inject, Injectable } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { DEVICE_INFO } from '../ports/device-info';
import type { DocumentStore } from './document.store';
import { SessionStore } from './session.store';
import { SettingsRegistry } from './settings-registry';

/** A step of the user that changed the slide, to be animated: pushed aside or turned like a page; +1 forward, -1 back. */
export interface SlideTurn {
  readonly style: 'push' | 'turn';
  readonly direction: 1 | -1;
}

/**
 * NAV-035: the animation of a slide change in full screen mode, its kind a setting for the whole app. It remembers the
 * last step of the user that changed the slide until the view that draws that slide asks for it. Only steps are remembered:
 * slides recomputed by a detection or a resize are not animated. Created at the app start, like the other settings.
 */
@Injectable({ providedIn: 'root' })
export class SlideTurnStore {
  private readonly session = inject(SessionStore);
  private readonly device = inject(DEVICE_INFO);
  private readonly style = inject(SettingsRegistry).register({
    id: 'turnAnimation',
    group: 'slideMode',
    labelKey: 'settings.slideMode.turnAnimation.label',
    persist: true,
    type: 'choice',
    defaultValue: TUNABLES.navigation.turnAnimation.defaultStyle,
    options: [
      { value: 'none', labelKey: 'settings.slideMode.turnAnimation.none' },
      { value: 'push', labelKey: 'settings.slideMode.turnAnimation.push' },
      { value: 'turn', labelKey: 'settings.slideMode.turnAnimation.turn' },
    ],
  });
  private pending: { readonly document: DocumentStore; readonly index: number; readonly direction: 1 | -1 } | null = null;

  /** Runs `turn`; a change of the shown slide or file is remembered as a step in `direction`. */
  run(direction: 1 | -1, turn: () => void): void {
    const [document, slide] = this.shown();
    turn();
    const [after, afterSlide] = this.shown();
    if (after && afterSlide !== undefined && (after !== document || afterSlide !== slide)) {
      this.pending = { document: after, index: afterSlide, direction };
    }
  }

  /** The step that led to this slide, handed out once; null where the change is to be shown without animation. */
  take(document: DocumentStore, index: number): SlideTurn | null {
    const pending = this.pending;
    this.pending = null;
    const style = this.style.value();
    if (pending?.document !== document || pending.index !== index || style === 'none' || this.device.prefersReducedMotion()) {
      return null;
    }
    return { style: style as SlideTurn['style'], direction: pending.direction };
  }

  private shown() {
    const document = this.session.activeDocument();
    return [document, document?.currentSlideIndex()] as const;
  }
}
