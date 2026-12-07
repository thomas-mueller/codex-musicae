import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { numberFontSize, numberFontWeight } from '../../core';
import type { SystemInfo } from '../../core';
import { systemColor } from './system-color';

/** ORG-031: how large the numbers on the pages are. */
export const NUMBER_SIZE_STYLE = {
  heightRatio: TUNABLES.layout.systemLabelHeightRatio,
  digitEm: TUNABLES.layout.systemLabelDigitEm,
  advanceEm: TUNABLES.layout.systemLabelAdvanceEm,
  minPx: TUNABLES.layout.systemLabelMinFontPx,
};

/**
 * ORG-028..ORG-031: the playing-order numbers of every music system (PLY-010), comma separated, at the height of the system
 * and horizontally centered on the page, as in V1; a system that is never played has none. Wider and flatter systems get
 * bolder numbers; they are as high as in V1 and smaller where they are wider than the system. On a highlighted system a
 * number has the darker shade of the fill (ORG-061). Positions are box × scale (page-local CSS px).
 */
@Component({
  selector: 'app-system-labels',
  template: `
    @for (label of labels(); track label.index) {
      <span
        class="label"
        data-testid="system-label"
        [attr.data-system]="label.index"
        [style.top.px]="label.top"
        [style.height.px]="label.height"
        [style.font-size.px]="label.fontSize"
        [style.font-weight]="label.weight"
        [style.color]="label.color"
      >{{ label.text }}</span>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .label {
      position: absolute;
      left: 0;
      right: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
      line-height: 1;
      font-family: var(--cm-font);
      color: var(--cm-org-number);
      pointer-events: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SystemLabels {
  /** The systems of one page. */
  readonly systems = input<readonly SystemInfo[]>([]);
  /** The playing-order numbers of all systems of the file: entry `index - 1` belongs to system `index`. */
  readonly numbers = input<readonly (readonly number[])[]>([]);
  readonly scale = input.required<number>();
  readonly highlighted = input(false);

  protected readonly labels = computed(() => {
    const scale = this.scale();
    const numbers = this.numbers();
    const highlighted = this.highlighted();
    return this.systems().flatMap(({ index, box }) => {
      const text = (numbers[index - 1] ?? []).join(TUNABLES.layout.numberSeparator);
      if (text === '') {
        return [];
      }
      return {
        index,
        text,
        top: box.y * scale,
        height: box.height * scale,
        fontSize: numberFontSize(box, scale, text.length, NUMBER_SIZE_STYLE),
        weight: numberFontWeight(box, TUNABLES.layout.systemLabelWeight),
        color: highlighted ? systemColor(index).number : null,
      };
    });
  });
}
