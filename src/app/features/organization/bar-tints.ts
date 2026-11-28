import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import type { Bar } from '../../core';
import type { ProvisionalBar } from '../../state/detection-run';

/**
 * ORG-027, DET-021: the highlight of the junction bars of one page, drawn only where the setting asks for it. It lies in the
 * blend layer; the bars themselves (`BarsLayer`) are above it. Positions are `bar.y × scale` (page-local CSS px).
 */
@Component({
  selector: 'app-bar-tints',
  template: `
    @for (bar of bars(); track $index) {
      <div class="tint" data-testid="org-bar-tint" [style.top.px]="bar.y * scale()" [style.height.px]="heightOf(bar)"></div>
    }
    @for (bar of provisionalBars(); track $index) {
      <div class="tint provisional" data-testid="org-bar-tint-provisional" [style.top.px]="bar.y * scale()" [style.height.px]="heightOf(bar)"></div>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .tint { position: absolute; left: 0; width: 100%; background: var(--cm-org-highlight); opacity: var(--cm-org-highlight-opacity); pointer-events: none; }
    .tint.provisional { opacity: var(--cm-org-highlight-provisional-opacity); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarTints {
  readonly bars = input<readonly Bar[]>([]);
  readonly provisionalBars = input<readonly ProvisionalBar[]>([]);
  readonly scale = input.required<number>();

  protected heightOf(bar: Bar | ProvisionalBar): number {
    return Math.max(bar.height * this.scale(), TUNABLES.colors.orgBar.minHeightPx);
  }
}
