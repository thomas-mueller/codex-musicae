import { computed, inject, Injectable } from '@angular/core';

import { SettingsRegistry } from './settings-registry';

/** ORG-026, ORG-027: what is highlighted. Systems and the bars between them exclude each other: both would tint the page. */
const HIGHLIGHTS = ['none', 'systems', 'bars'] as const;

/**
 * What organization mode draws over the pages, as two settings of the Display group. Created at the app start, so the
 * settings are registered before they are shown or reset. ORG-026, ORG-027, ORG-028, UIX-023
 */
@Injectable({ providedIn: 'root' })
export class OrgDisplayStore {
  private readonly registry = inject(SettingsRegistry);

  private readonly highlight = this.registry.register({
    id: 'highlight',
    group: 'display',
    labelKey: 'settings.display.highlight.label',
    persist: true,
    type: 'choice',
    defaultValue: 'none',
    options: HIGHLIGHTS.map((value) => ({ value, labelKey: `settings.display.highlight.${value}` })),
  }).value;
  readonly highlightSystems = computed(() => this.highlight() === 'systems');
  readonly highlightBars = computed(() => this.highlight() === 'bars');
  readonly numberSystems = this.registry.register({
    id: 'numberSystems',
    group: 'display',
    labelKey: 'settings.display.numberSystems',
    persist: true,
    type: 'boolean',
    defaultValue: true,
  }).value;
}
