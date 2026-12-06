import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/** ORG-035: the one choice of the refine tool: the rectangle is saved as drawn, or snapped to its content (hint mode). */
@Component({
  selector: 'app-refine-choice',
  imports: [ControlledToggleDirective, LabelDirective, MatButtonToggle, MatIcon],
  template: `
    <mat-button-toggle data-testid="refine-as-drawn" appLabel="refineAsDrawn" [appPressed]="!settings.refineHint()" (appToggle)="choose(false)"><mat-icon svgIcon="refineAsDrawn" /></mat-button-toggle>
    <mat-button-toggle data-testid="refine-hint" appLabel="refineHint" [appPressed]="settings.refineHint()" (appToggle)="choose(true)"><mat-icon svgIcon="refineHint" /></mat-button-toggle>
  `,
  styles: `:host { display: inline-flex; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RefineChoice {
  protected readonly settings = inject(ToolSettingsStore);
  private readonly ui = inject(UiStore);

  protected choose(hint: boolean): void {
    void this.settings.setRefineHint(hint);
    this.ui.closePopup();
  }
}
