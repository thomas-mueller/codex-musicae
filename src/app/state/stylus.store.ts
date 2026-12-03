import { Injectable } from '@angular/core';

import { PEN_INITIAL, reducePen } from '../core';
import type { PenEvent, PenState } from '../core';

/** The live pen state for palm rejection, kept across the stages of all modes. STY-004 */
@Injectable({ providedIn: 'root' })
export class StylusStore {
  private current: PenState = PEN_INITIAL;

  /** Not reactive: for per-event decisions. */
  penNow(): PenState {
    return this.current;
  }

  /** Cheap enough for every pointer event. */
  feedPen(event: PenEvent): void {
    this.current = reducePen(this.current, event);
  }
}
