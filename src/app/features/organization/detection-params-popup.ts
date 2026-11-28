import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { rangeOf, sameDetectionParams, withDetectionParam } from '../../core';
import type { DetectionParamKey } from '../../core';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { Icon } from '../shell/icon';
import { TooltipDirective } from '../shell/tooltip.directive';

/** The five parameters in the order shown; each is also the key of its icon and label. */
const PARAMS: readonly DetectionParamKey[] = ['minSystemWidth', 'maxSystemWidth', 'minSystemHeight', 'maxSystemHeight', 'dpi'];

/**
 * DET-030, DET-033: the technical parameters of a detection, as numbers. It opens with the values that produced the current
 * page. It only edits: the next rerun uses a change (`DetectionService.rerun`).
 */
@Component({
  selector: 'app-detection-params-popup',
  imports: [Icon, TooltipDirective, TranslocoPipe],
  template: `
    <div class="params" role="group" data-testid="detection-params" [attr.aria-label]="'a11y.detectionParams' | transloco">
      @for (row of rows(); track row.key) {
        <label class="param" [appTooltip]="row.key">
          <app-icon [name]="row.key" />
          <input
            type="number"
            inputmode="decimal"
            [attr.data-testid]="'param-' + row.key"
            [attr.aria-label]="'a11y.' + row.key | transloco"
            [min]="row.range.min"
            [max]="row.range.max"
            [step]="row.range.step"
            [value]="row.value"
            (change)="onChange(row.key, $event)"
          />
        </label>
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
  private readonly page = computed(() => Math.max(0, this.view.currentPage()));
  private readonly values = computed(() => {
    const doc = this.view.document();
    return doc === null ? TUNABLES.detection.defaultParams : (doc.paramsEdit()?.params ?? doc.detection.paramsOfPage(this.page()));
  });
  protected readonly rows = computed(() =>
    PARAMS.map((key) => ({ key, value: this.values()[key], range: rangeOf(key, TUNABLES.detection.paramLimits) })),
  );

  protected onChange(key: DetectionParamKey, event: Event): void {
    const input = event.target as HTMLInputElement;
    const before = this.values();
    const next = withDetectionParam(before, key, input.valueAsNumber, TUNABLES.detection.paramLimits);
    input.value = String(next[key]); // a value that was moved into its range may leave the bound value as it was
    if (!sameDetectionParams(before, next)) {
      this.view.document()?.paramsEdit.set({ pageIndex: this.page(), params: next });
    }
  }
}
