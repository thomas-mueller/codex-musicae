import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, translateSignal } from '@jsverse/transloco';

import { isPageMode } from '../../core';
import { Mode, UiStore } from '../../state/ui.store';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MenuOpenDirective } from '../../ui/menu/menu-open.directive';
import { IconKey } from '../../ui/icons/icon-key';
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
 * Segmented three-icon mode control with a menu button of settings and help; collapsed, as on a narrow window, the three
 * modes are in that menu and it is the only button. UIX-002, UIX-040, UIX-052
 */
@Component({
  selector: 'app-mode-switch',
  imports: [ControlledToggleDirective, LabelDirective, MatButtonToggle, MatButtonToggleGroup, MatDivider, MatIcon, MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger, MenuOpenDirective, NgTemplateOutlet, TranslocoPipe],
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

  /** UIX-062: settings and help, in the menu, below the modes and a divider where the menu holds them. */
  protected readonly pages = ['settings', 'help'] as const;
  protected readonly isPage = computed(() => isPageMode(this.store.mode()));

  protected choosePage(page: (typeof this.pages)[number]): void {
    this.store.togglePage(page);
    this.store.closePopup();
  }

  protected isDisabled(mode: Mode): boolean {
    return mode === 'presentation' && !this.store.hasDocument();
  }
}
