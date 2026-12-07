import { computed, effect, inject, Injectable, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import type { PageBreak } from '../core';
import { CLOCK } from './clock';
import type { DocumentStore } from './document.store';
import { SessionStore } from './session.store';
import { UiStore } from './ui.store';

/**
 * The slide format of the active file as the user changes it: the ratio (the per-PDF override of the current orientation,
 * which n slides per page switch off) and the slides per page. A change previews the slides for a while.
 * SLD-015, SLD-027, SLD-030, SLD-032, SLD-033, ORG-063
 */
@Injectable({ providedIn: 'root' })
export class AspectRatioService {
  private readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  private readonly clock = inject(CLOCK);
  /** What the latest change previews. A new object per change, so that its time starts again with each. */
  private readonly change = signal<{ readonly document: DocumentStore; readonly outline: boolean; readonly slides: boolean } | null>(null);

  /** The ready document of the active tab. */
  readonly document = computed(() => {
    const doc = this.session.activeDocument();
    return doc?.status() === 'ready' ? doc : null;
  });
  private readonly preview = computed(() => {
    const change = this.change();
    return change !== null && change.document === this.document() ? change : null;
  });
  /** SLD-033: whether the new shape of the active document is outlined, which it is for a while after a ratio change. */
  readonly highlighted = computed(() => this.preview()?.outline === true);
  /** ORG-063: whether the slides of the active document are highlighted and numbered for that while. */
  readonly previewingSlides = computed(() => this.preview()?.slides === true);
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
      this.ratioChanged(doc);
    }
  }

  /** SLD-030: back to the screen ratio; the override of the other orientation stays. */
  reset(): void {
    const doc = this.adjustable();
    if (doc && this.canReset()) {
      const orientation = doc.orientation();
      doc.ratioOverride.update(({ [orientation]: _removed, ...rest }) => rest);
      this.ratioChanged(doc);
    }
  }

  setPageBreak(pageBreak: PageBreak): void {
    const doc = this.document();
    if (doc && doc.pageBreak() !== pageBreak) {
      doc.pageBreak.set(pageBreak);
      this.change.set({ document: doc, outline: false, slides: true });
    }
  }

  /** ORG-063: a box the user sets shows at once. */
  endSlidePreview(): void {
    this.change.update((change) => change && { ...change, slides: false });
  }

  private ratioChanged(document: DocumentStore): void {
    this.change.set({ document, outline: true, slides: true });
  }

  /** The document whose ratio may be changed. */
  private adjustable(): DocumentStore | null {
    const doc = this.document();
    return doc && typeof doc.pageBreak() !== 'number' ? doc : null;
  }
}
