import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { rangeOf, sameDetectionParams, withDetectionParam } from '../../core';
import type { DetectionParamKey, ParamRange } from '../../core';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { TooltipDirective } from '../shell/tooltip.directive';
import { ValueStepper } from '../shell/value-stepper';

/** The five parameters in the order shown; each is also the key of its texts. */
const PARAMS: readonly DetectionParamKey[] = ['minSystemWidth', 'maxSystemWidth', 'minSystemHeight', 'maxSystemHeight', 'dpi'];

/** The sizes are kept as fractions of the page and shown in percent. */
const PERCENT = 100;
const factorOf = (key: DetectionParamKey): number => (key === 'dpi' ? 1 : PERCENT);

/**
 * DET-030, DET-033: the technical parameters of a detection: a short text and a number with − and + for each, sizes in
 * percent of the page. It opens with the values that produced the current page. It only edits: the next rerun uses a change
 * (`DetectionService.rerun`).
 */
@Component({
  selector: 'app-detection-params-popup',
  imports: [TooltipDirective, TranslocoPipe, ValueStepper],
  template: `
    <div class="params" role="group" data-testid="detection-params" [attr.aria-label]="'a11y.detectionParams' | transloco">
      @for (row of rows(); track row.key) {
        <div class="param">
          <span class="name" [appTooltip]="row.key">{{ 'detectionParam.' + row.key | transloco }}</span>
          <app-value-stepper
            [value]="row.value"
            [range]="row.range"
            [unit]="row.unit"
            [labelKey]="row.key"
            [testId]="'param-' + row.key"
            (valueChange)="onChange(row.key, $event)"
          />
        </div>
      }
    </div>
  `,
  styleUrl: './detection-params-popup.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // the keyboard layer leaves every key to a text field, so Escape is handled here (UIX-013)
  host: { '(keydown.escape)': 'ui.closePopup()' },
})
export class DetectionParamsPopup {
  protected readonly ui = inject(UiStore);
  private readonly view = inject(OrgViewStore);
  protected readonly rows = computed(() =>
    PARAMS.map((key) => {
      const factor = factorOf(key);
      const { min, max, step, precision } = rangeOf(key, TUNABLES.detection.paramLimits);
      const range: ParamRange = { min: min * factor, max: max * factor, step: Math.round(step * factor), precision: Math.round(precision * factor) };
      return {
        key,
        range,
        value: Math.round(this.view.shownParams()[key] * factor),
        unit: key === 'dpi' ? TUNABLES.layout.dpiUnit : TUNABLES.layout.percentSign,
      };
    }),
  );

  protected onChange(key: DetectionParamKey, shown: number): void {
    const before = this.view.shownParams();
    const next = withDetectionParam(before, key, shown / factorOf(key), TUNABLES.detection.paramLimits);
    if (!sameDetectionParams(before, next)) {
      this.view.document()?.paramsEdit.set({ pageIndex: Math.max(0, this.view.currentPage()), params: next });
    }
  }
}
