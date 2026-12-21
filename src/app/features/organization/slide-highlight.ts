import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import type { SlideArea } from '../../core';

const STYLE = TUNABLES.colors.slideHighlight;

/**
 * ORG-061, ORG-062: the slides of one page as filled areas and, if numbered, their numbers at the top right, in one size and weight from
 * tunables (a multiple of the text size, whatever the zoom). Numbers that meet in one corner stand side by side. It only
 * marks and takes no input. Positions are page points × scale.
 */
@Component({
  selector: 'app-slide-highlight',
  template: `
    @if (filled()) {
      @for (area of drawn(); track $index) {
        <div
          class="area"
          data-testid="slide-area"
          [attr.data-slides]="area.text"
          [style.left.px]="area.left"
          [style.top.px]="area.top"
          [style.width.px]="area.width"
          [style.height.px]="area.height"
          [style.background]="area.fill"
        ></div>
      }
    }
    @if (numbered()) {
      @for (area of drawn(); track $index) {
        <span
          class="number"
          data-testid="slide-number"
          [style.top.px]="area.top"
          [style.right]="area.numberRight"
          [style.font-size.rem]="fontRem"
          [style.font-weight]="weight"
          [style.color]="area.color"
        >{{ area.text }}</span>
      }
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .area { position: absolute; opacity: var(--cm-slide-highlight-opacity); }
    .number { position: absolute; line-height: 1; white-space: nowrap; font-family: var(--cm-font); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SlideHighlight {
  readonly areas = input.required<readonly SlideArea[]>();
  readonly scale = input.required<number>();
  readonly numbered = input(false);
  readonly filled = input(true);

  protected readonly fontRem = TUNABLES.layout.slideNumberRem;
  protected readonly weight = TUNABLES.layout.slideNumberWeight;

  protected readonly drawn = computed(() => {
    const scale = this.scale();
    /** By top right corner: how much of its width the numbers placed there take, in em of the number's font. */
    const taken = new Map<string, number>();
    return this.areas().map((area) => {
      const { x, y, width, height } = area.rect;
      const text = area.slides.join(TUNABLES.layout.numberSeparator);
      const corner = `${Math.round(x + width)}:${Math.round(y)}`;
      const offset = taken.get(corner) ?? 0;
      taken.set(corner, offset + (text.length + 1) * TUNABLES.layout.systemLabelAdvanceEm);
      const { fill, number } = STYLE.colors[area.color]!;
      return {
        text,
        left: x * scale,
        top: y * scale,
        width: width * scale,
        height: height * scale,
        fill,
        color: number,
        // from the right edge of the page layer
        numberRight: `calc(100% - ${(x + width) * scale}px - ${offset}em)`,
      };
    });
  });
}
