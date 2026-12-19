import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { DEFAULT_PAGE_VIEW, nextPageView, PAGE_BREAKS } from '../../core';
import type { PageBreak, PageViewBox } from '../../core';
import { AspectRatioService } from '../../state/aspect-ratio.service';
import { UiStore } from '../../state/ui.store';
import { LabelDirective } from '../../ui/button/label.directive';
import { ValueStepper } from './value-stepper';

/**
 * The Document area of the open file: the slide ratio and the slides per page, both stored in it, and what shows over its
 * pages. SLD-032, ORG-060, ORG-065
 */
@Component({
  selector: 'app-document-view',
  imports: [LabelDirective, MatCheckbox, MatFormField, MatIcon, MatIconButton, MatOption, MatSelect, TranslocoPipe, ValueStepper],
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
    <div class="boxes">
      @for (entry of boxes(); track entry.box) {
        <mat-checkbox
          [attr.data-testid]="entry.box"
          [checked]="entry.checked"
          [disabled]="entry.disabled"
          (change)="check(entry.box, $event.checked)"
          >{{ 'document.' + entry.box | transloco }}</mat-checkbox
        >
      }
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
    mat-form-field { width: 100%; }
    .boxes { display: flex; flex-direction: column; margin-block-start: var(--cm-settings-gap); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentView {
  protected readonly aspect = inject(AspectRatioService);
  private readonly ui = inject(UiStore);
  protected readonly options = PAGE_BREAKS;
  protected readonly range = TUNABLES.aspectRatio;
  protected readonly ratio = computed(() => this.aspect.document()?.aspectRatio() ?? null);
  protected readonly pageBreak = computed<PageBreak>(() => this.aspect.document()?.pageBreak() ?? 'off');

  protected readonly boxes = computed(() => {
    const doc = this.aspect.document();
    const shown = doc?.pageView() ?? DEFAULT_PAGE_VIEW;
    const entry = (box: PageViewBox, checked: boolean, usable = true) => ({ box, checked, disabled: !doc || !usable });
    return [
      entry('highlightSystems', shown.highlight === 'systems'),
      entry('numberSystems', shown.numbers === 'system'),
      entry('highlightSlides', shown.highlight === 'slides'),
      entry('numberSlides', shown.numbers === 'slide', shown.highlight === 'slides'),
      entry('showMarks', shown.marks),
    ];
  });

  protected choose(value: PageBreak): void {
    this.aspect.setPageBreak(value);
  }

  protected check(box: PageViewBox, checked: boolean): void {
    // ORG-065: a picked mark tool or a selected mark shows the marks, so hiding them releases both
    if (box === 'showMarks' && !checked) {
      this.ui.clearOrgTool();
      this.ui.deselect();
    }
    this.aspect.endSlidePreview();
    this.aspect.document()?.pageView.update((view) => nextPageView(view, box, checked));
  }
}
