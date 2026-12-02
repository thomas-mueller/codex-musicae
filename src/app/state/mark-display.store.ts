import { inject, Injectable } from '@angular/core';
import type { Signal } from '@angular/core';

import { CANDIDATE_FADINGS } from '../core';
import type { CandidateFading } from '../core';
import { SettingsRegistry } from './settings-registry';

/**
 * How marks are shown, as settings of the Display group. Created at the app start, so the settings are registered before they
 * are shown or reset. MRK-025, UIX-023
 */
@Injectable({ providedIn: 'root' })
export class MarkDisplayStore {
  private readonly registry = inject(SettingsRegistry);

  /** The registry only accepts the listed values. */
  readonly candidateFading = this.registry.register({
    id: 'candidateFading',
    group: 'display',
    labelKey: 'settings.display.candidateFading.label',
    persist: true,
    type: 'choice',
    defaultValue: 'linear',
    options: CANDIDATE_FADINGS.map((value) => ({ value, labelKey: `settings.display.candidateFading.${value}` })),
  }).value as Signal<CandidateFading>;
}
