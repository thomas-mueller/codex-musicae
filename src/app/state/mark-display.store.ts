import { inject, Injectable } from '@angular/core';
import type { Signal } from '@angular/core';

import { CANDIDATE_FADINGS } from '../core';
import type { CandidateFading } from '../core';
import { SettingsRegistry } from './settings-registry';

/**
 * How marks are shown, as settings of the Display group. Created at the app start, so the settings are registered before they
 * are shown or reset. MRK-025, MRK-027, UIX-023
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
  /** MRK-027: whether the marker chips show on the slides of annotation mode. */
  readonly marksWhileAnnotating = this.registry.register({
    id: 'marksWhileAnnotating',
    group: 'display',
    labelKey: 'settings.display.marksWhileAnnotating',
    persist: true,
    type: 'boolean',
    defaultValue: false,
  }).value;
}
