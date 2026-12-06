import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';

import type { ParamRange } from '../../core';
import { APP_VERSION } from '../../ports/app-version';
import { SETTINGS_GROUPS, SettingsRegistry, shownChoice } from '../../state/settings-registry';
import type { Setting } from '../../state/settings-registry';
import { UiStore } from '../../state/ui.store';
import { SettingsPage } from '../../ui/settings-page/settings-page';
import type { SettingsRow, SettingsSection } from '../../ui/settings-page/settings-page';
import { ValueStepper } from '../shell/value-stepper';

/** The group that ends with "Reset all settings": an action, not a setting, so it stays below whatever is registered. */
const RESET_GROUP = 'general';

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
        selected: option.value === shown,
        disabled: option.unavailable?.when() === true,
      }));
      return { ...base, kind: 'choice', options, disabled: !enabled };
    }
    default:
      return { ...base, kind: 'number' };
  }
}

/** The settings mode: the four groups with whatever is registered in them; no setting is named here. General ends with "Reset all settings", and the version closes the view. UIX-021, UIX-023, UIX-026, UIX-035 */
@Component({
  selector: 'app-settings-view',
  imports: [SettingsPage, ValueStepper],
  template: `
    <app-settings-page
      [sections]="sections()"
      [footnote]="version"
      footnoteLabelKey="a11y.versionInfo"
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
  `,
  styles: `:host { display: block; flex: 1; min-width: 0; min-height: 0; overflow-y: auto; background: var(--cm-bar-bg); color: var(--cm-icon); }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', '[attr.aria-label]': 'label()' },
})
export class SettingsView {
  private readonly registry = inject(SettingsRegistry);
  protected readonly ui = inject(UiStore);
  protected readonly version = inject(APP_VERSION);
  protected readonly label = translateSignal('a11y.settingsView');
  protected readonly sections = computed<readonly SettingsSection[]>(() =>
    SETTINGS_GROUPS.map((id) => ({
      id,
      titleKey: `settings.groups.${id}`,
      rows: this.registry.entries().filter((entry) => entry.definition.group === id).map(rowOf),
      action: id === RESET_GROUP ? { icon: 'resetSettings', labelKey: 'settings.reset.button' } : null,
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
