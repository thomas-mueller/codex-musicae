import { inject, Injectable } from '@angular/core';

import { clientToSlide, slidePointToUser, startOwner } from '../core';
import type { Point, Rect } from '../core';
import { newAnnotationId } from '../state/annotation-id';
import { SessionStore } from '../state/session.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { InkInput } from './ink-input';

/** ANN-032: what a tap with the stamp tool does. */
@Injectable({ providedIn: 'root' })
export class StampInput {
  private readonly session = inject(SessionStore);
  private readonly nav = inject(SlideNavStore);
  private readonly settings = inject(ToolSettingsStore);
  private readonly ink = inject(InkInput);

  /**
   * Places the selected stamp, its middle on the tap, on the page or filler tapped; on canvas grey nothing happens (as
   * ANN-010). The stamp then is the latest used one (ANN-047).
   */
  tap(client: Point, stageRect: Rect): void {
    const doc = this.session.activeDocument();
    const composition = this.ink.composition();
    const displayScale = this.nav.displayScale();
    if (!doc || doc.status() !== 'ready' || !composition || displayScale <= 0) {
      return;
    }
    const slidePoint = clientToSlide(client, stageRect, this.nav.view(), displayScale, { width: composition.width, height: composition.height });
    const owner = startOwner(composition, slidePoint);
    const box = owner ? doc.pageInfos()[owner.pageIndex]?.box : undefined;
    if (!owner || !box) {
      return;
    }
    const symbol = this.settings.stamp();
    doc.changeStamp({
      kind: 'stamp',
      before: null,
      after: {
        id: newAnnotationId(),
        pageIndex: owner.pageIndex,
        at: slidePointToUser(owner, box, slidePoint),
        symbol,
        sizePt: this.settings.stampSize(),
        color: this.settings.setting('pen').color, // ANN-021
        rotate: box.rotate,
      },
    });
    void this.settings.stampUsed(symbol);
  }
}
