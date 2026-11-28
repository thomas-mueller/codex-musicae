import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { numberFontSize, numberFontWeight } from '../../core';
import type { SystemInfo } from '../../core';

const SIZE_STYLE = {
  heightRatio: TUNABLES.layout.systemLabelHeightRatio,
  digitEm: TUNABLES.layout.systemLabelDigitEm,
  advanceEm: TUNABLES.layout.systemLabelAdvanceEm,
  minPx: TUNABLES.layout.systemLabelMinFontPx,
};

/**
 * ORG-028..ORG-031: the number of every music system on its page (the number mark labels use), centered in the system's own
 * box. Wider and flatter systems get a bolder number; it is as high as in V1 and smaller where it does not fit the system.
 * It has the color of the bars, and a contrasting one on a filled system. Positions are box × scale (page-local CSS px).
 */
@Component({
  selector: 'app-system-labels',
  template: `
    @for (label of labels(); track label.index) {
      <span
        class="label"
        data-testid="system-label"
        [class.on-fill]="filled()"
        [attr.data-system]="label.index"
        [style.left.px]="label.left"
        [style.top.px]="label.top"
        [style.width.px]="label.width"
        [style.height.px]="label.height"
        [style.font-size.px]="label.fontSize"
        [style.font-weight]="label.weight"
      >{{ label.number }}</span>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .label {
      position: absolute;
      display: flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
      line-height: 1;
      font-family: var(--cm-font);
      color: var(--cm-org-bar-tint);
      opacity: var(--cm-org-bar-opacity);
      pointer-events: none;
    }
    .label.on-fill { color: var(--cm-system-number-on-fill); opacity: var(--cm-system-number-on-fill-opacity); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SystemLabels {
  /** The systems of one page, in their order on it (DET-009): the position in this list is the number. */
  readonly systems = input<readonly SystemInfo[]>([]);
  readonly scale = input.required<number>();
  /** ORG-029: the systems are filled, so the numbers contrast with the area. */
  readonly filled = input(false);

  protected readonly labels = computed(() => {
    const scale = this.scale();
    return this.systems().map(({ index, box }, position) => {
      const number = position + 1;
      return {
        index,
        number,
        left: box.x * scale,
        top: box.y * scale,
        width: box.width * scale,
        height: box.height * scale,
        fontSize: numberFontSize(box, scale, String(number).length, SIZE_STYLE),
        weight: numberFontWeight(box, TUNABLES.layout.systemLabelWeight),
      };
    });
  });
}
