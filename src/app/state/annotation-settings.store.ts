import { inject, Injectable } from '@angular/core';
import type { Signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { SettingsRegistry } from './settings-registry';
import { ToolSettingsStore } from './tool-settings.store';

/**
 * How the annotation tools are set up, as settings of the Annotation section: one color for pen, text and stamps or one each, and
 * the number of stamp tools. Created at the app start, so the settings are registered before they are shown or reset; the
 * tool settings follow them. ANN-055, ANN-056, UIX-023
 */
@Injectable({ providedIn: 'root' })
export class AnnotationSettingsStore {
  private readonly registry = inject(SettingsRegistry);

  /** ANN-056 */
  readonly sameColor = this.registry.register({
    id: 'sameAnnotationColor',
    group: 'general',
    labelKey: 'settings.annotation.sameColor.label',
    hintKey: 'settings.annotation.sameColor.hint',
    persist: true,
    type: 'boolean',
    defaultValue: true,
  }).value;
  /** ANN-055 */
  readonly stampTools = this.registry.register({
    id: 'stampTools',
    group: 'general',
    labelKey: 'settings.annotation.stampTools',
    persist: true,
    type: 'count',
    defaultValue: TUNABLES.stamps.tools.defaultCount,
    min: TUNABLES.stamps.tools.min,
    max: TUNABLES.stamps.tools.max,
    step: TUNABLES.stamps.tools.step,
  }).value as Signal<number>;

  constructor() {
    inject(ToolSettingsStore).follow({ sameColor: this.sameColor, stampTools: this.stampTools });
  }
}
