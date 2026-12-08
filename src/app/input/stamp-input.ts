import { inject, Injectable } from '@angular/core';

import { displayToUser } from '../core';
import type { Point, Rect } from '../core';
import { newAnnotationId } from '../state/annotation-id';
import { SessionStore } from '../state/session.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { DrawSurfaces } from './draw-surface';
import { MoveInput } from './move-input';

/** ANN-032: what a tap with the stamp tool does. */
@Injectable({ providedIn: 'root' })
export class StampInput {
  private readonly session = inject(SessionStore);
  private readonly settings = inject(ToolSettingsStore);
  private readonly surfaces = inject(DrawSurfaces);
  private readonly mover = inject(MoveInput);

  /**
   * Places the selected stamp, its middle on the tap, on the page tapped; beside the pages, and where it would overlap a
   * stamp (ANN-054), nothing happens. The stamp then is the latest used one.
   */
  tap(client: Point, stageRect: Rect): void {
    if (this.mover.overlapsStamp(client, stageRect)) {
      return; // ANN-054
    }
    const doc = this.session.activeDocument();
    const place = this.surfaces.at(client, stageRect);
    if (!doc || doc.status() !== 'ready' || !place) {
      return;
    }
    const box = doc.pageInfos()[place.pageIndex]?.box;
    if (!box) {
      return;
    }
    const symbol = this.settings.stamp();
    doc.changeStamp({
      kind: 'stamp',
      before: null,
      after: {
        id: newAnnotationId(),
        pageIndex: place.pageIndex,
        at: displayToUser(place.toUnits(client), box),
        symbol,
        sizePt: this.settings.stampSize(),
        color: this.settings.colorOf('stamp'), // ANN-056
        rotate: box.rotate,
      },
    });
    void this.settings.stampUsed(symbol);
  }
}
