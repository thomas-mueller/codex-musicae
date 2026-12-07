import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { ParamRange } from '../../core';
import { SETTINGS_GROUPS, SettingsRegistry } from '../../state/settings-registry';
import type { Setting } from '../../state/settings-registry';
import { UiStore } from '../../state/ui.store';
import { SettingsPage } from '../../ui/settings-page/settings-page';
import type { SettingsRow, SettingsSection } from '../../ui/settings-page/settings-page';
import { ValueStepper } from '../shell/value-stepper';

/** UIX-074: "Reset all settings" stands on top. */
const RESET_ACTION = { icon: 'resetSettings', labelKey: 'settings.reset.button' } as const;

function rowOf(setting: Setting): SettingsRow {
  const { definition, enabled } = setting;
  const base = { id: definition.id, labelKey: definition.labelKey, hintKey: definition.hintKey, heading: definition.heading };
  switch (definition.type) {
    case 'boolean':
      return { ...base, kind: 'switch', checked: setting.value() === true, disabled: !enabled };
    case 'choice': {
      const options = definition.options.map(({ value, labelKey }) => ({ value, labelKey }));
      return { ...base, kind: 'choice', value: String(setting.value()), options, disabled: !enabled };
    }
    default:
      return { ...base, kind: 'number' };
  }
}

/** The Settings area: "Reset all settings", and the sections (general, full screen) with whatever is registered in them; no setting is named here. UIX-021, UIX-023, UIX-074 */
@Component({
  selector: 'app-settings-view',
  imports: [SettingsPage, TranslocoPipe, ValueStepper],
  template: `
    <app-settings-page
      [action]="resetAction"
      [sections]="sections()"
      (switched)="set($event.id, $event.checked)"
      (chosen)="set($event.id, $event.value)"
      (acted)="ui.requestReset()"
    >
      <!-- ANN-055, NAV-026: minus, value, plus as elsewhere -->
      <ng-template let-id>
        @if (numberSetting(id); as number) {
          <app-value-stepper
            [testId]="id"
            [labelKey]="number.labelKey"
            [value]="number.value"
            [range]="number.range"
            [unit]="number.unitKey ? (number.unitKey | transloco) : ''"
            (valueChange)="set(id, $event)"
          />
        }
      </ng-template>
    </app-settings-page>
  `,
  styles: `:host { display: block; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsView {
  private readonly registry = inject(SettingsRegistry);
  protected readonly ui = inject(UiStore);
  protected readonly resetAction = RESET_ACTION;
  protected readonly sections = computed<readonly SettingsSection[]>(() =>
    SETTINGS_GROUPS.map((id) => ({
      id,
      titleKey: `settings.groups.${id}`,
      rows: this.registry.entries().filter((entry) => entry.definition.group === id).map(rowOf),
    })),
  );

  private setting(id: string): Setting | undefined {
    return this.registry.entries().find((entry) => entry.definition.id === id);
  }

  protected numberSetting(id: string): { labelKey: string; value: number; range: ParamRange; unitKey: string | null } | null {
    const setting = this.setting(id);
    const definition = setting?.definition;
    if (definition?.type !== 'count' && definition?.type !== 'seconds') {
      return null;
    }
    const { labelKey, min, max, step } = definition;
    const unitKey = definition.type === 'seconds' ? 'settings.unit.seconds' : null;
    return { labelKey, unitKey, value: setting!.value() as number, range: { min, max, step, precision: step } };
  }

  protected set(id: string, value: boolean | string | number): void {
    void this.setting(id)?.set(value);
  }
}
