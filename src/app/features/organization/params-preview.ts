import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { paramsPreview } from '../../core';
import type { DetectionParams, Rect, Size } from '../../core';

/** The corners of a rectangle as a closed ring that starts and ends at its top left corner. */
const ring = ({ x, y, width, height }: Rect): readonly string[] => [
  `${x}px ${y}px`,
  `${x + width}px ${y}px`,
  `${x + width}px ${y + height}px`,
  `${x}px ${y + height}px`,
  `${x}px ${y}px`,
];

/**
 * ORG-049: what the size limits of the detection allow, drawn in the middle of a page: the area of the largest system is
 * filled, the area of the smallest one inside it is left open. With one minimum of zero, two bars show the limits of the
 * other direction; with both, the whole area is filled.
 */
@Component({
  selector: 'app-params-preview',
  template: '<div class="area" data-testid="params-preview" [attr.data-shape]="shape()" [style.clip-path]="shape()"></div>',
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .area { width: 100%; height: 100%; background: var(--cm-params-preview); opacity: var(--cm-params-preview-opacity); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParamsPreviewLayer {
  /** The page as it is shown, in CSS px. */
  readonly size = input.required<Size>();
  readonly params = input.required<DetectionParams>();

  /**
   * One polygon of both rings with the even-odd rule: what lies in the inner ring is outside the shape. The two edges that
   * join the rings lie on each other and enclose nothing.
   */
  protected readonly shape = computed(() => {
    const { outer, inner } = paramsPreview(this.size(), this.params());
    return `polygon(evenodd, ${[...ring(outer), ...ring(inner)].join(', ')})`;
  });
}
