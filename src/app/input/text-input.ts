import { inject, Injectable } from '@angular/core';

import { TEXT_METRICS } from '../../config/text-metrics';
import { TUNABLES } from '../../config/tunables';
import { clientToSlide, draftOf, newDraft, newTextAnchor, startOwner, textAt } from '../core';
import type { Point, Rect, SlideComposition } from '../core';
import { SessionStore } from '../state/session.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { TextEditStore } from '../state/text-edit.store';
import { ToolSettingsStore } from '../state/tool-settings.store';

/** Where a text is written. Implemented by the text editor of the slide view. */
interface TextSurface {
  composition(): SlideComposition | null;
  /** The input takes up the text being written and gets the focus. Called inside the tap: the keyboard needs that. */
  focus(): void;
}

/** ANN-040…ANN-042: what a tap with the text tool does. */
@Injectable({ providedIn: 'root' })
export class TextInput {
  private readonly session = inject(SessionStore);
  private readonly nav = inject(SlideNavStore);
  private readonly settings = inject(ToolSettingsStore);
  private readonly edit = inject(TextEditStore);
  private surface: TextSurface | null = null;

  /** The returned function removes the surface. */
  attach(surface: TextSurface): () => void {
    this.surface = surface;
    return () => {
      if (this.surface === surface) {
        this.surface = null;
      }
    };
  }

  /**
   * While a text is written, a tap elsewhere only confirms it. Else a tap on a text opens that one, a tap on a page or on
   * filler starts a new one, and a tap on canvas grey does nothing (as ANN-010).
   */
  tap(client: Point, stageRect: Rect): void {
    if (this.edit.editing()) {
      this.edit.commit();
      return;
    }
    const surface = this.surface;
    const doc = this.session.activeDocument();
    const composition = surface?.composition() ?? null;
    const displayScale = this.nav.displayScale();
    if (!surface || !doc || doc.status() !== 'ready' || !composition || displayScale <= 0) {
      return;
    }
    const view = this.nav.view();
    const slidePoint = clientToSlide(client, stageRect, view, displayScale, { width: composition.width, height: composition.height });
    const boxOfPage = (page: number) => doc.pageInfos()[page]?.box;
    const padPt = TUNABLES.textNote.hitPaddingPx / (displayScale * view.zoom);
    const hit = textAt(composition, slidePoint, (page) => doc.textsOfPage(page), boxOfPage, padPt, TEXT_METRICS);
    if (hit) {
      this.edit.open(doc, hit.placement, draftOf(hit.note));
    } else {
      const owner = startOwner(composition, slidePoint);
      const box = owner ? boxOfPage(owner.pageIndex) : undefined;
      if (!owner || !box) {
        return;
      }
      const sizePt = this.settings.textSize();
      this.edit.open(doc, owner, newDraft({
        pageIndex: owner.pageIndex,
        at: newTextAnchor(owner, box, slidePoint, sizePt, TEXT_METRICS),
        sizePt,
        color: this.settings.setting('pen').color, // ANN-021
        rotate: box.rotate,
      }));
    }
    surface.focus();
  }
}
