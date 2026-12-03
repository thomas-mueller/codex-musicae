import { computed, inject, Injectable } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { cursorShape } from '../core';
import type { CursorShape, Point } from '../core';

/** A pencil with a dot of the size of the stroke at its tip (the pen), else a circle or a crosshair (the highlighter). */
type StrokeCursorShape =
  | CursorShape
  | { readonly kind: 'pencil'; readonly diameterPx: number }
  /** The selected stamp as large as it will be placed: one em on screen. */
  | { readonly kind: 'stamp'; readonly symbol: string; readonly emPx: number };
import { SlideNavStore } from '../state/slide-nav.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { UiStore } from '../state/ui.store';

/** Where the stroke cursor is shown. Implemented by the cursor circle of the slide view. */
interface CursorSurface {
  /** Client position of the mouse or pen; null while there is none over the stage. */
  cursorAt(client: Point | null): void;
}

/** The cursor of the pen, the highlighter and the stamp: its shape (reactive) and its position (not reactive, per pointer event). ANN-046, ANN-036 */
@Injectable({ providedIn: 'root' })
export class CursorInput {
  private readonly ui = inject(UiStore);
  private readonly nav = inject(SlideNavStore);
  private readonly settings = inject(ToolSettingsStore);
  private surface: CursorSurface | null = null;

  /** Null where the usual cursor stays: outside annotation mode, without a slide and without the pen, highlighter or stamp. */
  readonly stroke = computed<{ readonly shape: StrokeCursorShape; readonly color: string } | null>(() => {
    const tool = this.ui.tool();
    if (this.ui.mode() !== 'annotation' || tool === null || tool === 'eraser' || tool === 'text' || tool === 'mover') {
      return null;
    }
    const scale = this.nav.displayScale();
    if (scale <= 0) {
      return null;
    }
    const pxPerPt = scale * this.nav.view().zoom;
    if (tool === 'stamp') {
      const shape = { kind: 'stamp', symbol: this.settings.stamp(), emPx: this.settings.stampSize() * pxPerPt } as const;
      return { shape, color: this.settings.colorOf('stamp') };
    }
    const { widthPt, color } = this.settings.style(tool);
    const shape: StrokeCursorShape =
      tool === 'pen' ? { kind: 'pencil', diameterPx: widthPt * pxPerPt } : cursorShape(widthPt, pxPerPt, TUNABLES.annotation.cursorCrosshairBelowPx);
    return { shape, color };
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
