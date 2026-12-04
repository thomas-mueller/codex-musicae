import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { numberBox } from '../../core';
import type { NumberStyle, SlideFrame } from '../../core';

const STYLE = TUNABLES.layout.slideFrame;
const NUMBER_STYLE: NumberStyle = { sizePt: STYLE.numberSizePt, advanceEm: STYLE.numberAdvanceEm, insetPt: STYLE.numberInsetPt };

/**
 * ORG-051..ORG-055: the slide rectangles of one page: borders in the color and style of the slide, thin where it continues
 * elsewhere, and its number in a corner. It only marks and takes no input. Positions are page points × scale.
 */
@Component({
  selector: 'app-slide-frames',
  template: `
    @for (frame of drawn(); track $index) {
      <div
        class="frame"
        data-testid="slide-frame"
        [attr.data-slides]="frame.text"
        [style.left.px]="frame.left"
        [style.top.px]="frame.top"
        [style.width.px]="frame.width"
        [style.height.px]="frame.height"
        [style.border-color]="frame.color"
        [style.border-style]="frame.line"
        [style.border-top-width.px]="frame.topWidth"
        [style.border-bottom-width.px]="frame.bottomWidth"
      ></div>
      @if (numbered()) {
        <span
          class="number"
          [style.left.px]="frame.number.left"
          [style.top.px]="frame.number.top"
          [style.height.px]="frame.number.size"
          [style.width.px]="frame.number.width"
          [style.font-size.px]="frame.number.size"
          [style.justify-content]="frame.number.align"
          [style.color]="frame.color"
          [style.opacity]="opacity"
        >{{ frame.text }}</span>
      }
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .frame { position: absolute; box-sizing: border-box; border-left-width: var(--cm-slide-frame-line); border-right-width: var(--cm-slide-frame-line); }
    .number { position: absolute; display: flex; align-items: center; line-height: 1; white-space: nowrap; font-family: var(--cm-font); font-weight: bold; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SlideFrames {
  readonly frames = input.required<readonly SlideFrame[]>();
  readonly scale = input.required<number>();
  /** ORG-055: with the choice "slide numbers". */
  readonly numbered = input(false);
  protected readonly opacity = STYLE.numberOpacity;

  protected readonly drawn = computed(() => {
    const scale = this.scale();
    const width = (thin: boolean): number => (thin ? STYLE.thinLineWidthPx : STYLE.lineWidthPx);
    return this.frames().map((frame) => {
      const text = frame.slides.join(TUNABLES.layout.numberSeparator);
      const box = numberBox(frame.rect, text, frame.corner, NUMBER_STYLE);
      return {
        text,
        left: frame.rect.x * scale,
        top: frame.rect.y * scale,
        width: frame.rect.width * scale,
        height: frame.rect.height * scale,
        color: TUNABLES.colors.slideFrame[frame.color],
        line: STYLE.lines[frame.style],
        topWidth: width(frame.thinTop),
        bottomWidth: width(frame.thinBottom),
        number: {
          left: box.x * scale,
          top: box.y * scale,
          width: box.width * scale,
          size: box.height * scale,
          align: frame.corner === 'topRight' || frame.corner === 'bottomRight' ? 'flex-end' : 'flex-start',
        },
      };
    });
  });
}
