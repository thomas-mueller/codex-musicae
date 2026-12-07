import { computed, effect, inject, Injectable, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { CLOCK } from './clock';
import type { DocumentStore } from './document.store';
import { SessionStore } from './session.store';
import { UiStore } from './ui.store';

/**
 * The slide aspect ratio of the active file as the user changes it: it writes the per-PDF override of the current
 * orientation and says for how long to show the new shape. With n slides per page it cannot be changed.
 * SLD-015, SLD-027, SLD-030, SLD-032, SLD-033
 */
@Injectable({ providedIn: 'root' })
export class AspectRatioService {
  private readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  private readonly clock = inject(CLOCK);
  /** A new object per change, so that its time starts again with each. */
  private readonly change = signal<{ readonly document: DocumentStore } | null>(null);

  /** The ready document of the active tab. */
  readonly document = computed(() => {
    const doc = this.session.activeDocument();
    return doc?.status() === 'ready' ? doc : null;
  });
  /** SLD-033: whether the new shape of the active document is highlighted, which it is for a while after a change. */
  readonly highlighted = computed(() => {
    const document = this.change()?.document;
    return document !== undefined && document === this.document();
  });
  readonly canAdjust = computed(() => this.adjustable() !== null);
  /** SLD-030: there is an override to remove. */
  readonly canReset = computed(() => {
    const doc = this.adjustable();
    return !!doc && doc.ratioOverride()[doc.orientation()] !== undefined;
  });

  constructor() {
    // SLD-033: `T:layout.ratioHighlightMs` runs only while the sidenav does not cover the page.
    effect((onCleanup) => {
      if (this.change() !== null && !this.ui.sidenavCovers()) {
        onCleanup(this.clock.schedule(TUNABLES.layout.ratioHighlightMs, () => this.change.set(null)));
      }
    });
  }

  /** SLD-015: `ratio`, within the limits, for the current orientation. */
  set(ratio: number): void {
    const doc = this.adjustable();
    if (doc) {
      const orientation = doc.orientation();
      doc.ratioOverride.update((override) => ({ ...override, [orientation]: ratio }));
      this.change.set({ document: doc });
    }
  }

  /** SLD-030: back to the screen ratio; the override of the other orientation stays. */
  reset(): void {
    const doc = this.adjustable();
    if (doc && this.canReset()) {
      const orientation = doc.orientation();
      doc.ratioOverride.update(({ [orientation]: _removed, ...rest }) => rest);
      this.change.set({ document: doc });
    }
  }

  /** The document whose ratio may be changed. */
  private adjustable(): DocumentStore | null {
    const doc = this.document();
    return doc && typeof doc.pageBreak() !== 'number' ? doc : null;
  }
}
