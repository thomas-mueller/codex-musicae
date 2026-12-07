import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TranslocoPipe, translateSignal } from '@jsverse/transloco';

import { Mode, UiStore } from '../../state/ui.store';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MenuOpenDirective } from '../../ui/menu/menu-open.directive';
import { IconKey } from '../../ui/icons/icon-key';
import { MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';

interface ModeEntry {
  readonly mode: Mode;
  readonly icon: IconKey;
  readonly labelKey: string;
}

const POPUP_MENU = 'modes';

/**
 * Segmented three-icon mode control with the button of the sidenav; collapsed, as on a narrow window, one menu button holds
 * the three modes and the sidenav. UIX-002, UIX-077
 */
@Component({
  selector: 'app-mode-switch',
  imports: [ControlledToggleDirective, LabelDirective, MatButtonToggle, MatButtonToggleGroup, MatDivider, MatIcon, MatIconButton, MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger, MenuOpenDirective, TranslocoPipe],
  templateUrl: './mode-switch.html',
  styles: `:host { display: inline-flex; flex: none; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'label()' },
})
export class ModeSwitch {
  protected readonly store = inject(UiStore);
  protected readonly label = translateSignal('a11y.modeSwitch');
  protected readonly popupId = POPUP_MENU;
  readonly collapsed = input(false);
  protected readonly entries: readonly ModeEntry[] = [
    { mode: 'organization', icon: 'modeOrganization', labelKey: 'modeOrganization' },
    { mode: 'annotation', icon: 'modeAnnotation', labelKey: 'modeAnnotation' },
    { mode: 'presentation', icon: 'modePresentation', labelKey: 'modePresentation' },
  ];

  /** setMode runs inside the tap: presentation mode needs the user gesture (PLT-004). */
  protected choose(mode: Mode): void {
    this.store.setMode(mode);
    this.store.closePopup();
  }

  protected toggleSidenav(): void {
    this.store.toggleSidenav();
    this.store.closePopup();
  }

  protected isDisabled(mode: Mode): boolean {
    return mode === 'presentation' && !this.store.hasDocument();
  }
}
