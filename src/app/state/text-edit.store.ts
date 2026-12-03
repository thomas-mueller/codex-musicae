import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';

import { TEXT_METRICS } from '../../config/text-metrics';
import { finishDraft, typeDraft } from '../core';
import type { InkTransform, TextDraft } from '../core';
import { newAnnotationId } from './annotation-id';
import type { DocumentStore } from './document.store';
import { UiStore } from './ui.store';

/** The text being written: in which file, on which occurrence of its page, and what it holds. */
interface TextSession {
  readonly doc: DocumentStore;
  readonly placement: InkTransform;
  readonly draft: TextDraft;
  /** The slide the file showed when the writing began. */
  readonly slide: number;
}

/**
 * ANN-040…ANN-042: at most one text is written at a time. Nothing of it is in the document before it is confirmed, so
 * whatever leaves the page confirms it: this store does for the tool, the mode, the slide and the size class, and whoever
 * saves, switches or closes a file calls `commit` first.
 */
@Injectable({ providedIn: 'root' })
export class TextEditStore {
  private readonly ui = inject(UiStore);
  private readonly sessionSignal = signal<TextSession | null>(null);

  readonly session = this.sessionSignal.asReadonly();
  readonly editing = computed(() => this.sessionSignal() !== null);

  constructor() {
    effect(() => {
      const session = this.sessionSignal();
      const tool = this.ui.tool();
      if (session !== null && (tool !== 'text' || session.doc.currentSlideIndex() !== session.slide)) {
        untracked(() => this.commit());
      }
    });
  }

  open(doc: DocumentStore, placement: InkTransform, draft: TextDraft): void {
    this.commit();
    this.sessionSignal.set({ doc, placement, draft, slide: untracked(() => doc.currentSlideIndex()) });
  }

  type(value: string): void {
    this.sessionSignal.update((session) => session && { ...session, draft: typeDraft(session.draft, value, TEXT_METRICS) });
  }

  /** ANN-041: keeps what was written, as one undo step; without a text being written nothing happens. */
  commit(): void {
    const session = untracked(this.sessionSignal);
    if (session === null) {
      return;
    }
    this.sessionSignal.set(null);
    const change = finishDraft(session.draft, newAnnotationId());
    if (change !== null) {
      session.doc.changeText(change);
    }
  }

  /** Escape: the document stays as it was. */
  discard(): void {
    this.sessionSignal.set(null);
  }
}
