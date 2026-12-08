import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { candidateDistance, candidateOpacity, chosenEnd, endZones } from '../../core';
import type { EndZone, PendingJump, SystemEnd, SystemInfo } from '../../core';

/** A zone as drawn: `strength` is the 0..1 opacity of a candidate of a half-defined jump, null without one. */
interface DrawnZone extends EndZone {
  readonly strength: number | null;
}

/**
 * MRK-018..MRK-020: while marks are placed, the ends of every system of a page that take a tap are the targets.
 * MRK-024, MRK-025: with a half-defined jump they are its candidates, faded with their distance from the chosen system,
 * whose chosen end is highlighted. The highlight takes no taps, so a tap on it falls through to the page (MRK-026).
 */
@Component({
  selector: 'app-mark-layer',
  imports: [TranslocoPipe],
  template: `
    @if (chosen(); as rect) {
      <div
        class="chosen"
        data-testid="mark-chosen"
        [attr.data-end]="rect.end"
        [style.left.px]="rect.x * scale()"
        [style.top.px]="rect.y * scale()"
        [style.width.px]="rect.width * scale()"
        [style.height.px]="rect.height * scale()"
      ></div>
    }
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
        [style.opacity]="zone.strength"
        (click)="zoneTap.emit(zone)"
      ></button>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    /* MRK-060: fills without outline that fade from the outer edge of the system inwards. */
    .zone { position: absolute; box-sizing: border-box; padding: 0; background: transparent; border: 0; pointer-events: auto; cursor: pointer; }
    .zone::before, .chosen::before { content: ''; position: absolute; inset: 0; background: linear-gradient(to var(--cm-fade-to), var(--cm-zone), transparent); opacity: var(--cm-slide-highlight-opacity); }
    .zone { --cm-zone: var(--cm-mark-zone); }
    /* Under the candidate of its own system, which a short system may overlap. */
    .chosen { position: absolute; --cm-zone: var(--cm-mark-chosen); }
    [data-end='left'] { --cm-fade-to: right; }
    [data-end='right'] { --cm-fade-to: left; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkLayer {
  /** The systems of one page in reading order. */
  readonly systems = input.required<readonly SystemInfo[]>();
  readonly scale = input.required<number>();
  /** The ends that take a tap now (`toolEnds`). */
  readonly ends = input.required<readonly SystemEnd[]>();
  readonly pageIndex = input.required<number>();
  readonly pending = input<PendingJump | null>(null);
  /** MRK-037: the chosen end is in another file: every end is a candidate at full strength and nothing here is highlighted. */
  readonly otherFile = input(false);
  /** Systems per page of the document: what the distance of a candidate is counted in. */
  readonly pageSystemCounts = input.required<readonly number[]>();
  /** `system` is the 1-based number of the system on its page. */
  readonly zoneTap = output<EndZone>();

  private readonly boxes = computed(() => this.systems().map((s) => s.box));

  protected readonly zones = computed<DrawnZone[]>(() => {
    const pending = this.pending();
    const fading = TUNABLES.marks.candidate.fading;
    return endZones(this.boxes(), TUNABLES.marks.endZoneRatio, this.ends()).flatMap((zone): DrawnZone[] => {
      if (pending === null) {
        return [{ ...zone, strength: null }];
      }
      if (this.otherFile()) {
        return [{ ...zone, strength: 1 }];
      }
      const system = { pageIndex: this.pageIndex(), system: zone.system };
      const distance = candidateDistance(pending, system, this.pageSystemCounts());
      return distance === null ? [] : [{ ...zone, strength: candidateOpacity(fading, distance, TUNABLES.marks.candidate) }];
    });
  });

  protected readonly chosen = computed(() => {
    const pending = this.pending();
    if (pending === null || this.otherFile()) {
      return null;
    }
    const { at, end } = chosenEnd(pending);
    if (at.pageIndex !== this.pageIndex()) {
      return null;
    }
    const zone = endZones(this.boxes(), TUNABLES.marks.endZoneRatio, [end]).find((candidate) => candidate.system === at.system);
    return zone ? { ...zone.rect, end } : null;
  });
}
