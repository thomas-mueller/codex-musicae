import { effect, inject, Injectable } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { CLOCK } from './clock';
import { SessionStore } from './session.store';
import { SettingsRegistry } from './settings-registry';
import { UiStore } from './ui.store';

const MS_PER_SECOND = 1000;

/**
 * The dead times of slide mode, two settings for the whole app in the Slide mode section, one for pointer input (finger, pen, mouse: taps,
 * swipes and the wheel) and one for keys and pedals: a slide change asked for shortly after the last one is dropped, not queued. Created at the app start, like the other settings. NAV-025, NAV-026, NAV-027
 */
@Injectable({ providedIn: 'root' })
export class SlideDeadTimeStore {
  private readonly clock = inject(CLOCK);
  private readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  private readonly registry = inject(SettingsRegistry);
  private readonly setting = this.register('deadTime', 'settings.slideMode.deadTime.keys', TUNABLES.navigation.deadTime.defaultSec);
  private readonly touchSetting = this.register('deadTimeTouch', 'settings.slideMode.deadTime.touch', TUNABLES.navigation.deadTime.touchDefaultSec);
  /** When the slide last changed in this stay in slide mode. */
  private changedAt: number | null = null;

  constructor() {
    // Entering slide mode starts no dead time.
    effect(() => {
      if (this.ui.mode() !== 'presentation') {
        this.changedAt = null;
      }
    });
  }

  /** Runs `turn` unless the slide changed too short a time ago. The time starts only if `turn` changed the slide. */
  run(turn: () => void, pointer = false): void {
    const now = this.clock.now();
    const dead = (pointer ? this.touchSetting : this.setting).value();
    if (this.changedAt !== null && now - this.changedAt < dead * MS_PER_SECOND) {
      return;
    }
    const [document, slide] = this.shown();
    turn();
    const [after, afterSlide] = this.shown();
    if (after !== document || afterSlide !== slide) {
      this.changedAt = now;
    }
  }

  private register(id: 'deadTime' | 'deadTimeTouch', labelKey: string, defaultValue: number) {
    return this.registry.register({
      id,
      group: 'slideMode',
      labelKey,
      heading: { labelKey: 'settings.slideMode.deadTime.title', hintKey: 'settings.slideMode.deadTime.hint' },
      persist: true,
      type: 'seconds',
      defaultValue,
      min: TUNABLES.navigation.deadTime.minSec,
      max: TUNABLES.navigation.deadTime.maxSec,
      step: TUNABLES.navigation.deadTime.stepSec,
    });
  }

  private shown() {
    const document = this.session.activeDocument();
    return [document, document?.currentSlideIndex()] as const;
  }
}
