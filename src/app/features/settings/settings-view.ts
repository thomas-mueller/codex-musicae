import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';

import type { ParamRange } from '../../core';
import { SETTINGS_GROUPS, SettingsRegistry, shownChoice } from '../../state/settings-registry';
import type { Setting } from '../../state/settings-registry';
import { UiStore } from '../../state/ui.store';
import { PageColumn } from '../../ui/page-column/page-column';
import { SettingsPage } from '../../ui/settings-page/settings-page';
import type { SettingsRow, SettingsSection } from '../../ui/settings-page/settings-page';
import { ValueStepper } from '../shell/value-stepper';

/** UIX-061: "Reset all settings" stands next to the title. */
const RESET_ACTION = { icon: 'resetSettings', labelKey: 'settings.reset.button' } as const;

function rowOf(setting: Setting): SettingsRow {
  const { definition, enabled } = setting;
  const base = { id: definition.id, labelKey: definition.labelKey };
  switch (definition.type) {
    case 'boolean':
      return { ...base, kind: 'switch', checked: setting.value() === true, disabled: !enabled };
    case 'choice': {
      const shown = shownChoice(definition, setting.value());
      const options = definition.options.map((option) => ({
        value: option.value,
        labelKey: option.labelKey,
        disabled: option.unavailable?.when() === true,
      }));
      return { ...base, kind: 'choice', value: String(shown), options, disabled: !enabled };
    }
    default:
      return { ...base, kind: 'number' };
  }
}

/** The settings mode: the title with "Reset all settings" next to it, and the four sections (general, organization, annotation, slide mode) with whatever is registered in them; no setting is named here. UIX-021, UIX-023, UIX-058…UIX-061 */
@Component({
  selector: 'app-settings-view',
  imports: [PageColumn, SettingsPage, ValueStepper],
  template: `
    <app-page-column>
    <app-settings-page
      titleKey="settings.title"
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
            (valueChange)="set(id, $event)"
          />
        }
      </ng-template>
    </app-settings-page>
    </app-page-column>
  `,
  styles: `:host { display: flex; flex: 1; min-width: 0; min-height: 0; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', '[attr.aria-label]': 'label()' },
})
export class SettingsView {
  private readonly registry = inject(SettingsRegistry);
  protected readonly ui = inject(UiStore);
  protected readonly resetAction = RESET_ACTION;
  protected readonly label = translateSignal('a11y.settingsView');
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

  protected numberSetting(id: string): { labelKey: string; value: number; range: ParamRange } | null {
    const setting = this.setting(id);
    const definition = setting?.definition;
    if (definition?.type !== 'count' && definition?.type !== 'seconds') {
      return null;
    }
    const { labelKey, min, max, step } = definition;
    return { labelKey, value: setting!.value() as number, range: { min, max, step, precision: step } };
  }

  protected set(id: string, value: boolean | string | number): void {
    void this.setting(id)?.set(value);
  }
}
