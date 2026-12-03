import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import type { Bar } from '../../core';
import type { ProvisionalBar } from '../../state/detection-run';
import { barKey } from './bar-rows';
import type { BarLines } from './bar-rows';

/**
 * ORG-008, ORG-025, ORG-027, DET-021: the junction bars of one page as full-width strips over the whitespace gaps. Bars are
 * display only and take no taps; their tint is `BarTints`. Positions are `bar.y × scale` (page-local CSS px).
 * MRK-053: a bar carries the lines of the marks beside it: green before the start system, red after a stop, blue dashed
 * after a slide break. Several lines in one gap lie apart.
 */
@Component({
  selector: 'app-bars-layer',
  template: `
    @for (bar of bars(); track $index) {
      <div class="bar" data-testid="org-bar" [style.top.px]="bar.y * scale()" [style.height.px]="heightOf(bar)">
        @if (linesOf(bar); as marks) {
          @if (marks.stop) {
            <span class="line stop" data-testid="org-bar-stop-line"></span>
          }
          @if (marks.break) {
            <span class="line break" data-testid="org-bar-break-line"></span>
          }
          @if (marks.start) {
            <span class="line start" data-testid="org-bar-start-line"></span>
          }
        }
      </div>
    }
    @for (bar of provisionalBars(); track $index) {
      <div class="bar" data-testid="org-bar-provisional" [style.top.px]="bar.y * scale()" [style.height.px]="heightOf(bar)"></div>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .bar { position: absolute; left: 0; width: 100%; }
    .line { position: absolute; left: 0; right: 0; top: calc(50% - var(--cm-gap-line) / 2); border-top: var(--cm-gap-line) solid; }
    .line.stop { color: var(--cm-mark-stop); transform: translateY(calc(-2 * var(--cm-gap-line))); }
    .line.break { color: var(--cm-mark-break); border-top-style: dashed; }
    .line.start { color: var(--cm-mark-start); transform: translateY(calc(2 * var(--cm-gap-line))); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarsLayer {
  readonly bars = input<readonly Bar[]>([]);
  readonly provisionalBars = input<readonly ProvisionalBar[]>([]);
  readonly scale = input.required<number>();
  /** By `barKey` (MRK-053); bars without an entry show no line. */
  readonly lines = input<ReadonlyMap<string, BarLines>>(new Map());

  protected linesOf(bar: Bar): BarLines | undefined {
    return this.lines().get(barKey(bar.junction, bar.pageIndex));
  }

  protected heightOf(bar: Bar): number {
    return Math.max(bar.height * this.scale(), TUNABLES.colors.orgBar.minHeightPx);
  }
}
