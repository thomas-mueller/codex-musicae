import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { endZones } from '../../core';
import type { EndZone, SystemEnd, SystemInfo } from '../../core';

/** MRK-018..MRK-020: while marks are placed, the ends of every system of a page that take a tap are the targets. */
@Component({
  selector: 'app-mark-layer',
  imports: [TranslocoPipe],
  template: `
    @for (zone of zones(); track zone.system + zone.end) {
      <button
        type="button"
        class="zone"
        data-tool-layer
        data-zone
        data-testid="mark-zone"
        [attr.data-system]="zone.system"
        [attr.data-print]="systems()[zone.system - 1]!.index"
        [attr.data-end]="zone.end"
        [attr.aria-label]="(zone.end === 'left' ? 'a11y.systemStart' : 'a11y.systemEnd') | transloco"
        [style.left.px]="zone.rect.x * scale()"
        [style.top.px]="zone.rect.y * scale()"
        [style.width.px]="zone.rect.width * scale()"
        [style.height.px]="zone.rect.height * scale()"
        (click)="zoneTap.emit(zone)"
      ></button>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .zone { position: absolute; box-sizing: border-box; padding: 0; background: transparent; border: 1px dashed var(--cm-accent); pointer-events: auto; cursor: pointer; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkLayer {
  /** The systems of one page in reading order. */
  readonly systems = input.required<readonly SystemInfo[]>();
  readonly scale = input.required<number>();
  /** The ends that take a tap now (`toolEnds`). */
  readonly ends = input.required<readonly SystemEnd[]>();
  /** `system` is the 1-based number of the system on its page. */
  readonly zoneTap = output<EndZone>();

  protected readonly zones = computed(() => endZones(this.systems().map((s) => s.box), TUNABLES.marks.endZoneRatio, this.ends()));
}
