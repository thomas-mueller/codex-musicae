import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslocoPipe } from '@jsverse/transloco';

/** One panel: a title and lines of text, all translation keys. */
export interface PanelItem {
  readonly id: string;
  readonly titleKey: string;
  readonly lineKeys: readonly string[];
}

/** Expandable panels (Material) in the flat look of the page's text (theme: `cm-panel`), all closed at first. UIX-063 */
@Component({
  selector: 'app-panel-list',
  imports: [MatExpansionModule, TranslocoPipe],
  template: `
    <mat-accordion multi displayMode="flat">
      @for (item of items(); track item.id) {
        <mat-expansion-panel class="cm-panel" [attr.data-panel]="item.id">
          <mat-expansion-panel-header>
            <mat-panel-title>{{ item.titleKey | transloco }}</mat-panel-title>
          </mat-expansion-panel-header>
          @for (key of item.lineKeys; track key) {
            <p>{{ key | transloco }}</p>
          }
        </mat-expansion-panel>
      }
    </mat-accordion>
  `,
  styles: `
    :host { display: block; margin-block: var(--cm-settings-gap); }
    p { margin: 0 0 var(--cm-settings-gap); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PanelList {
  readonly items = input.required<readonly PanelItem[]>();
}
