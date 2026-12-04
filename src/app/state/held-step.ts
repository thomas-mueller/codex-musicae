import { inject, Injectable, Injector } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { CLOCK } from './clock';
import type { DocumentStore } from './document.store';
import { OrgViewStore } from './org-view.store';
import { SessionStore } from './session.store';
import { UiStore } from './ui.store';

/**
 * The repetition of a held next or previous trigger in annotation and organization mode, timed by the app: every key, tap
 * zone and button that can be held uses it. NAV-029
 */
@Injectable({ providedIn: 'root' })
export class HeldStep {
  private readonly clock = inject(CLOCK);
  private readonly ui = inject(UiStore);
  // The document stores are looked up when a repetition is due: the input services that hold need none to be created.
  private readonly injector = inject(Injector);

  /**
   * Calls `step` after `delayMs` and then every `gestures.holdRepeatIntervalMs` until the returned function is called. It
   * ends by itself at the first or last slide or page of the file, and when the mode or the file changes. While a stroke
   * is being drawn nothing is stepped.
   */
  hold(direction: 1 | -1, step: () => void, delayMs: number): () => void {
    const mode = this.ui.mode();
    let file: DocumentStore | null | undefined; // the one shown at the first repetition
    let cancel: (() => void) | null = null;
    const repeat = (): void => {
      const shown = this.injector.get(SessionStore).activeDocument();
      file ??= shown;
      if (this.ui.mode() !== mode || shown !== file || !this.canStep(direction, shown)) {
        return;
      }
      if (!this.ui.strokeInProgress()) {
        step();
      }
      cancel = this.clock.schedule(TUNABLES.gestures.holdRepeatIntervalMs, repeat);
    };
    if (mode === 'annotation' || mode === 'organization') {
      cancel = this.clock.schedule(delayMs, repeat);
    }
    return () => cancel?.();
  }

  /** Within the file: a held trigger never leads into another one. */
  private canStep(direction: 1 | -1, document: DocumentStore | null): boolean {
    if (this.ui.mode() === 'organization') {
      const org = this.injector.get(OrgViewStore);
      return direction === 1 ? org.canNext() : org.canPrevious();
    }
    if (document?.status() !== 'ready') {
      return false;
    }
    const target = document.currentSlideIndex() + direction;
    return target >= 0 && target < document.slideCount();
  }
}
