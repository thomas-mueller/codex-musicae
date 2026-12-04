import { computed, inject, Injectable, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { stepAspectRatio } from '../core';
import { CLOCK } from './clock';
import type { DocumentStore } from './document.store';
import { PageBreakStore } from './page-break.store';
import { SessionStore } from './session.store';

/**
 * The step and reset buttons of the slide aspect ratio, which write the per-PDF override of the current orientation, and
 * the ratio to highlight after a change. With n slides per page they are off. SLD-013, SLD-015, SLD-022, SLD-027, SLD-030
 */
@Injectable({ providedIn: 'root' })
export class AspectRatioService {
  private readonly session = inject(SessionStore);
  private readonly pageBreaks = inject(PageBreakStore);
  private readonly clock = inject(CLOCK);
  private readonly highlightedSignal = signal<number | null>(null);
  private cancelHighlight: (() => void) | null = null;

  /** SLD-022: the new ratio for `T:layout.ratioHighlightMs` after a change, else null. */
  readonly highlighted = this.highlightedSignal.asReadonly();
  readonly canShowMore = computed(() => this.canStep('more'));
  readonly canShowLess = computed(() => this.canStep('less'));
  /** SLD-030: there is an override to remove. */
  readonly canReset = computed(() => {
    const doc = this.adjustable();
    return !!doc && doc.ratioOverride()[doc.orientation()] !== undefined;
  });

  showMore(): void {
    this.step('more');
  }

  showLess(): void {
    this.step('less');
  }

  /** SLD-030: back to the screen ratio; the override of the other orientation stays. */
  reset(): void {
    const doc = this.adjustable();
    if (doc && this.canReset()) {
      const orientation = doc.orientation();
      doc.ratioOverride.update(({ [orientation]: _removed, ...rest }) => rest);
      this.highlight(doc.aspectRatio());
    }
  }

  private step(direction: 'more' | 'less'): void {
    const doc = this.adjustable();
    if (doc && this.canStep(direction)) {
      const orientation = doc.orientation();
      doc.ratioOverride.update((o) => ({ ...o, [orientation]: stepAspectRatio(doc.aspectRatio(), direction, TUNABLES.aspectRatio) }));
      this.highlight(doc.aspectRatio());
    }
  }

  private highlight(ratio: number): void {
    this.cancelHighlight?.();
    this.highlightedSignal.set(ratio);
    this.cancelHighlight = this.clock.schedule(TUNABLES.layout.ratioHighlightMs, () => this.highlightedSignal.set(null));
  }

  /** The document whose ratio the buttons may change. */
  private adjustable(): DocumentStore | null {
    return typeof this.pageBreaks.pageBreak() === 'number' ? null : this.session.activeDocument();
  }

  private canStep(direction: 'more' | 'less'): boolean {
    const doc = this.adjustable();
    return !!doc && stepAspectRatio(doc.aspectRatio(), direction, TUNABLES.aspectRatio) !== doc.aspectRatio();
  }
}
