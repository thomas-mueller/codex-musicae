import { computed, inject, Injectable } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { cursorShape } from '../core';
import type { CursorShape, Point } from '../core';
import { SlideNavStore } from '../state/slide-nav.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { UiStore } from '../state/ui.store';

/** Where the stroke cursor is shown. Implemented by the cursor circle of the slide view. */
interface CursorSurface {
  /** Client position of the mouse or pen; null while there is none over the stage. */
  cursorAt(client: Point | null): void;
}

/** The cursor of the pen and the highlighter: its shape (reactive) and its position (not reactive, per pointer event). ANN-026 */
@Injectable({ providedIn: 'root' })
export class CursorInput {
  private readonly ui = inject(UiStore);
  private readonly nav = inject(SlideNavStore);
  private readonly settings = inject(ToolSettingsStore);
  private surface: CursorSurface | null = null;

  /** Null where the usual cursor stays: outside annotation mode, without a slide and without the pen or highlighter. */
  readonly stroke = computed<{ readonly shape: CursorShape; readonly color: string } | null>(() => {
    const tool = this.ui.tool();
    if (this.ui.mode() !== 'annotation' || tool === null || tool === 'eraser') {
      return null;
    }
    const scale = this.nav.displayScale();
    if (scale <= 0) {
      return null;
    }
    const { widthPt, color } = this.settings.style(tool);
    return { shape: cursorShape(widthPt, scale * this.nav.view().zoom, TUNABLES.annotation.cursorCrosshairBelowPx), color };
  });

  /** The returned function removes the surface. */
  attach(surface: CursorSurface): () => void {
    this.surface = surface;
    return () => {
      if (this.surface === surface) {
        this.surface = null;
      }
    };
  }

  at(client: Point | null): void {
    this.surface?.cursorAt(client);
  }
}
