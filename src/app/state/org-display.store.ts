import { inject, Injectable } from '@angular/core';

import { SettingsRegistry } from './settings-registry';

/**
 * What organization mode draws over the pages, as three settings of the Display group. Created at the app start, so the
 * settings are registered before they are shown or reset. ORG-026, ORG-027, ORG-028, UIX-023
 */
@Injectable({ providedIn: 'root' })
export class OrgDisplayStore {
  private readonly registry = inject(SettingsRegistry);

  readonly highlightSystems = this.toggle('highlightSystems', false).value;
  readonly highlightBars = this.toggle('highlightBars', false).value;
  readonly numberSystems = this.toggle('numberSystems', true).value;

  private toggle(id: string, defaultValue: boolean) {
    return this.registry.register({ id, group: 'display', labelKey: `settings.display.${id}`, persist: true, type: 'boolean', defaultValue });
  }
}
