import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { numberFontSize, numberFontWeight } from '../../core';
import type { SlideArea, SystemInfo } from '../../core';
import { NUMBER_SIZE_STYLE } from './system-labels';

const STYLE = TUNABLES.colors.slideHighlight;

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

/**
 * ORG-061, ORG-062: the slides of one page as filled areas and, if numbered, their numbers at the top right, as large and
 * bold as the numbers of their systems would be on average. Numbers that meet in one corner stand side by side. It only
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
          [style.font-size.px]="area.fontSize"
          [style.font-weight]="area.weight"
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
  /** The systems of the page: what the size of a number is measured on. */
  readonly systems = input.required<readonly SystemInfo[]>();
  readonly scale = input.required<number>();
  readonly numbered = input(false);
  readonly filled = input(true);

  protected readonly drawn = computed(() => {
    const scale = this.scale();
    /** By top right corner: how much of its width the numbers placed there take, in px. */
    const taken = new Map<string, number>();
    return this.areas().map((area) => {
      const { x, y, width, height } = area.rect;
      const text = area.slides.join(TUNABLES.layout.numberSeparator);
      const boxes = this.systems()
        .filter((system) => system.index >= area.firstSystem && system.index <= area.lastSystem)
        .map((system) => system.box);
      const fontSize = mean(boxes.map((box) => numberFontSize(box, scale, text.length, NUMBER_SIZE_STYLE)));
      const corner = `${Math.round(x + width)}:${Math.round(y)}`;
      const offset = taken.get(corner) ?? 0;
      taken.set(corner, offset + (text.length + 1) * NUMBER_SIZE_STYLE.advanceEm * fontSize);
      const { fill, number } = STYLE.colors[area.color]!;
      return {
        text,
        left: x * scale,
        top: y * scale,
        width: width * scale,
        height: height * scale,
        fill,
        color: number,
        fontSize,
        weight: Math.round(mean(boxes.map((box) => numberFontWeight(box, TUNABLES.layout.systemLabelWeight)))),
        // from the right edge of the page layer
        numberRight: `calc(100% - ${(x + width) * scale - offset}px)`,
      };
    });
  });
}
