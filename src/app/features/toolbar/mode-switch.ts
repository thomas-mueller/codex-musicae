import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';

import { Mode, UiStore } from '../../state/ui.store';
import { AnchoredMenuDirective } from '../shell/anchored-menu.directive';
import { IconKey } from '../../ui/icons/icon-key';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';

interface ModeEntry {
  readonly mode: Mode;
  readonly icon: IconKey;
  readonly labelKey: string;
}

const POPUP_MODES = 'modes';

/** Segmented three-icon mode control; collapsed it is one button with a menu of the three. UIX-002, UIX-037, UIX-040 */
@Component({
  selector: 'app-mode-switch',
  imports: [AnchoredMenuDirective, ControlledToggleDirective, LabelDirective, MatButtonToggle, MatButtonToggleGroup, MatIcon, NgTemplateOutlet],
  templateUrl: './mode-switch.html',
  styleUrl: '../shell/menu.css',
  styles: `:host { display: inline-flex; flex: none; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'label()' },
})
export class ModeSwitch {
  protected readonly store = inject(UiStore);
  protected readonly label = translateSignal('a11y.modeSwitch');
  protected readonly popupId = POPUP_MODES;
  readonly collapsed = input(false);
  protected readonly entries: readonly ModeEntry[] = [
    { mode: 'organization', icon: 'modeOrganization', labelKey: 'modeOrganization' },
    { mode: 'annotation', icon: 'modeAnnotation', labelKey: 'modeAnnotation' },
    { mode: 'presentation', icon: 'modePresentation', labelKey: 'modePresentation' },
  ];

  protected readonly currentIcon = computed<IconKey>(
    () => this.entries.find((entry) => entry.mode === this.store.workMode())?.icon ?? 'modeAnnotation',
  );

  /** setMode runs inside the tap: presentation mode needs the user gesture (PLT-004). */
  protected choose(mode: Mode): void {
    this.store.setMode(mode);
    this.store.closePopup();
  }

  protected isDisabled(mode: Mode): boolean {
    return mode === 'presentation' && !this.store.hasDocument();
  }
}
