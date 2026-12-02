import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { IconButton } from '../shell/icon-button';

/** ORG-035: the one choice of the refine tool: the rectangle is saved as drawn, or snapped to its content (hint mode). */
@Component({
  selector: 'app-refine-choice',
  imports: [IconButton],
  template: `
    <button appIconButton icon="refineAsDrawn" labelKey="refineAsDrawn" data-testid="refine-as-drawn" [toggled]="!settings.refineHint()" (pressed)="choose(false)"></button>
    <button appIconButton icon="refineHint" labelKey="refineHint" data-testid="refine-hint" [toggled]="settings.refineHint()" (pressed)="choose(true)"></button>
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
