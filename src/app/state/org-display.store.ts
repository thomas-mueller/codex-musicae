import { computed, inject, Injectable } from '@angular/core';

import { shownChoice, SettingsRegistry } from './settings-registry';

/** ORG-026, ORG-027: what is highlighted. Systems and the bars between them exclude each other: both would tint the page. */
const HIGHLIGHTS = ['none', 'systems', 'bars'] as const;

/** ORG-055: what is written on the pages. */
const NUMBERS = ['system', 'slide', 'none'] as const;

/**
 * What organization mode draws over the pages, as three settings of the Display group. Created at the app start, so the
 * settings are registered before they are shown or reset. ORG-026, ORG-027, ORG-051, ORG-055, UIX-023
 */
@Injectable({ providedIn: 'root' })
export class OrgDisplayStore {
  private readonly registry = inject(SettingsRegistry);

  private readonly highlight = this.registry.register({
    id: 'highlight',
    group: 'organization',
    labelKey: 'settings.display.highlight.label',
    persist: true,
    type: 'choice',
    defaultValue: 'none',
    options: HIGHLIGHTS.map((value) => ({ value, labelKey: `settings.display.highlight.${value}` })),
  }).value;
  readonly highlightSystems = computed(() => this.highlight() === 'systems');
  readonly highlightBars = computed(() => this.highlight() === 'bars');
  readonly showSlides = this.registry.register({
    id: 'showSlides',
    group: 'organization',
    labelKey: 'settings.display.showSlides',
    persist: true,
    type: 'boolean',
    defaultValue: false,
  }).value;

  private readonly pageNumbers = this.registry.register({
    id: 'pageNumbers',
    group: 'organization',
    labelKey: 'settings.display.pageNumbers.label',
    persist: true,
    type: 'choice',
    defaultValue: 'system',
    options: NUMBERS.map((value) => ({
      value,
      labelKey: `settings.display.pageNumbers.${value}`,
      // slide numbers stand on the rectangles
      ...(value === 'slide' ? { unavailable: { when: computed(() => !this.showSlides()), shows: 'system' } } : {}),
    })),
    // the V2 switch "Number systems" before this choice
    replaces: { id: 'numberSystems', value: (saved) => (saved === false ? 'none' : saved === true ? 'system' : undefined) },
  });
  private readonly shownNumbers = computed(() => shownChoice(this.pageNumbers.definition, this.pageNumbers.value()));
  readonly numberSystems = computed(() => this.shownNumbers() === 'system');
  readonly numberSlides = computed(() => this.shownNumbers() === 'slide');
}
