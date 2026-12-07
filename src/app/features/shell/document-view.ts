import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { PAGE_BREAKS } from '../../core';
import type { PageBreak } from '../../core';
import { AspectRatioService } from '../../state/aspect-ratio.service';
import { LabelDirective } from '../../ui/button/label.directive';
import { ValueStepper } from './value-stepper';

/** The Document area: the slide ratio and the slides per page of the open file, both stored in it. SLD-032 */
@Component({
  selector: 'app-document-view',
  imports: [LabelDirective, MatFormField, MatIcon, MatIconButton, MatOption, MatSelect, TranslocoPipe, ValueStepper],
  template: `
    <div class="row ratio">
      <span>{{ 'document.ratio' | transloco }}</span>
      <span class="control">
        <app-value-stepper
          labelKey="document.ratio"
          testId="ratio"
          down="showMore"
          up="showLess"
          [range]="range"
          [value]="ratio()"
          [disabled]="!aspect.canAdjust()"
          (valueChange)="aspect.set($event)"
        />
        <button matIconButton appLabel="ratioReset" disabledInteractive [disabled]="!aspect.canReset()" (click)="aspect.reset()"><mat-icon svgIcon="ratioReset" /></button>
      </span>
    </div>
    <div class="row">
      <span id="document-page-break">{{ 'document.pageBreak.label' | transloco }}</span>
      <mat-form-field class="cm-sized-field" appearance="outline" subscriptSizing="dynamic">
        <mat-select
          data-testid="page-break"
          aria-labelledby="document-page-break"
          [attr.data-value]="pageBreak()"
          [value]="pageBreak()"
          [disabled]="!aspect.document()"
          (selectionChange)="choose($event.value)"
        >
          @for (option of options; track option) {
            <mat-option [value]="option" [attr.data-value]="option">{{ 'document.pageBreak.' + option | transloco }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
  `,
  styles: `
    :host { display: block; }
    /* as the rows of the settings: the name left, the control right */
    .row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; column-gap: var(--cm-settings-gap); min-height: var(--cm-touch-target); margin-block-start: var(--cm-settings-gap); }
    .row > :nth-child(2) { justify-self: end; max-width: 100%; }
    /* the ratio's control is wider than half a narrow sidenav: it then takes a line of its own */
    .ratio { display: flex; flex-wrap: wrap; justify-content: space-between; }
    .control { display: flex; align-items: center; margin-inline-start: auto; }
    mat-form-field { width: 80%; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentView {
  protected readonly aspect = inject(AspectRatioService);
  protected readonly options = PAGE_BREAKS;
  protected readonly range = TUNABLES.aspectRatio;
  protected readonly ratio = computed(() => this.aspect.document()?.aspectRatio() ?? null);
  protected readonly pageBreak = computed<PageBreak>(() => this.aspect.document()?.pageBreak() ?? 'off');

  protected choose(value: PageBreak): void {
    this.aspect.document()?.pageBreak.set(value);
  }
}
