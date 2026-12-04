import { effect, inject, Injectable } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { CLOCK } from './clock';
import { SessionStore } from './session.store';
import { SettingsRegistry } from './settings-registry';
import { UiStore } from './ui.store';

const MS_PER_SECOND = 1000;

/**
 * The dead time of slide mode, one setting for the whole app in the Slide mode group: a slide change asked for shortly after
 * the last one is dropped, not queued. Created at the app start, like the other settings. NAV-025, NAV-026, NAV-027
 */
@Injectable({ providedIn: 'root' })
export class SlideDeadTimeStore {
  private readonly clock = inject(CLOCK);
  private readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  private readonly setting = inject(SettingsRegistry).register({
    id: 'deadTime',
    group: 'slideMode',
    labelKey: 'settings.slideMode.deadTime',
    persist: true,
    type: 'seconds',
    defaultValue: TUNABLES.navigation.deadTime.defaultSec,
    min: TUNABLES.navigation.deadTime.minSec,
    max: TUNABLES.navigation.deadTime.maxSec,
    step: TUNABLES.navigation.deadTime.stepSec,
  });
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
  run(turn: () => void): void {
    const now = this.clock.now();
    if (this.changedAt !== null && now - this.changedAt < this.setting.value() * MS_PER_SECOND) {
      return;
    }
    const [document, slide] = this.shown();
    turn();
    const [after, afterSlide] = this.shown();
    if (after !== document || afterSlide !== slide) {
      this.changedAt = now;
    }
  }

  private shown() {
    const document = this.session.activeDocument();
    return [document, document?.currentSlideIndex()] as const;
  }
}
