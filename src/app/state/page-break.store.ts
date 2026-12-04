import { computed, inject, Injectable } from '@angular/core';

import type { PageBreak } from '../core';
import { SettingsRegistry } from './settings-registry';

const OPTIONS = ['off', 'auto', '1', '2', '3', '4'] as const;

/**
 * The page-break mode, one setting for the whole app in the Slide mode group. Created at the app start, so the setting is
 * registered before it is shown or reset. SLD-023, UIX-023
 */
@Injectable({ providedIn: 'root' })
export class PageBreakStore {
  private readonly setting = inject(SettingsRegistry).register({
    id: 'pageBreak',
    group: 'slideMode',
    labelKey: 'settings.slideMode.pageBreak.label',
    persist: true,
    type: 'choice',
    defaultValue: 'off',
    options: OPTIONS.map((value) => ({ value, labelKey: `settings.slideMode.pageBreak.${value}` })),
  });

  /** The registry only accepts the listed values. */
  readonly pageBreak = computed<PageBreak>(() => {
    const value = this.setting.value();
    return value === 'off' || value === 'auto' ? value : (Number(value) as PageBreak);
  });
}
