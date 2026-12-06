import { inject, Injectable } from '@angular/core';

import { SettingsRegistry } from './settings-registry';

/**
 * How marks are shown, as a setting of the Annotation section. Created at the app start, so the settings are registered before they
 * are shown or reset. MRK-027, UIX-023
 */
@Injectable({ providedIn: 'root' })
export class MarkDisplayStore {
  private readonly registry = inject(SettingsRegistry);

  /** MRK-027: whether the marker chips show on the slides of annotation mode. */
  readonly marksWhileAnnotating = this.registry.register({
    id: 'marksWhileAnnotating',
    group: 'annotation',
    labelKey: 'settings.display.marksWhileAnnotating',
    persist: true,
    type: 'boolean',
    defaultValue: false,
  }).value;
}
