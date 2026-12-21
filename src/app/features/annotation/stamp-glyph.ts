import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { STAMP_SHAPES } from '../../../config/stamp-shapes';
import { TUNABLES } from '../../../config/tunables';
import { parsePath, stampBoxSize } from '../../core';
import type { StampShape } from '../../core';

/** An outline as path data in px from the top-left corner of the box (y down). */
function pathData(path: string, box: StampShape['box'], emPx: number): string {
  const [left, , , top] = box;
  return parsePath(path)
    .map(({ op, values }) => `${op}${values.map((value, i) => ((i % 2 === 0 ? value - left : top - value) * emPx).toFixed(2)).join(' ')}`)
    .join('');
}

/**
 * One stamp symbol in the current color: an element clipped to the outline, or a line of text. Without `span` it is as large
 * as the stamp's box (preview, cursor); with it, that many ems wide and high, so that symbols side by side keep their sizes
 * relative to each other (menus, buttons); a symbol that is larger is shrunk to fit. It is no icon: icons come from the sprite (UIX-029).
 */
@Component({
  selector: 'app-stamp-glyph',
  template: `
    @if (view(); as view) {
      @if (view.clip !== null) {
        <span class="outline" [style.width.px]="view.width" [style.height.px]="view.height" [style.clip-path]="view.clip"></span>
      } @else if (view.accidental !== null) {
        <svg [attr.width]="view.width" [attr.height]="view.height" fill="currentColor">
          <text
            x="0" [attr.y]="view.baseline" [attr.font-size]="view.emPx" [attr.font-family]="fontFamily"
            [attr.textLength]="view.textWidth" lengthAdjust="spacingAndGlyphs" [textContent]="view.text"
          ></text>
          <path [attr.d]="view.accidental" />
        </svg>
      } @else {
        <span class="text" [class.italic]="view.italic" [style.font-family]="fontFamily" [style.font-size.px]="view.emPx" [textContent]="view.text"></span>
      }
    }
  `,
  styles: `
    :host { display: flex; align-items: center; justify-content: center; pointer-events: none; }
    .outline { display: block; flex: none; background: currentcolor; }
    .text { line-height: 1; white-space: nowrap; }
    .italic { font-style: italic; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[attr.data-symbol]': 'symbol()',
    '[style.width.px]': 'view()?.outerWidth',
    '[style.height.px]': 'view()?.outerHeight',
  },
})
export class StampGlyph {
  readonly symbol = input.required<string>();
  /** The size of one em on screen, in CSS px. */
  readonly emPx = input.required<number>();
  readonly span = input<number | null>(null);
  protected readonly fontFamily = TUNABLES.textNote.fontFamily;

  protected readonly view = computed(() => {
    const shape = STAMP_SHAPES[this.symbol()];
    if (!shape) {
      return null;
    }
    const span = this.span();
    const [left, bottom, right, top] = shape.box;
    const fit = span === null ? 1 : Math.min(1, span / Math.max(right - left, top - bottom));
    const emPx = this.emPx() * fit;
    const { width, height } = stampBoxSize(shape, emPx);
    const cell = span === null ? null : span * this.emPx();
    const size = { emPx, width, height, outerWidth: cell ?? width, outerHeight: cell ?? height };
    if ('text' in shape) {
      const accidental = shape.accidental === undefined ? null : pathData(shape.accidental, shape.box, emPx);
      return { ...size, clip: null, text: shape.text, italic: shape.italic === true, accidental, baseline: top * emPx, textWidth: ((shape.textRight ?? right) - left) * emPx };
    }
    return { ...size, clip: `path('${pathData(shape.path, shape.box, emPx)}')`, text: '', italic: false, accidental: null, baseline: 0, textWidth: 0 };
  });
}
