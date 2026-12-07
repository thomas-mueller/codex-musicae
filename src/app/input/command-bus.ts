import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import type { Observable } from 'rxjs';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Semantic commands. Raw key, wheel and pointer events become these in `input/`; nothing else reads them. DEC-022 */
export type Command =
  /** `touch`: the trigger was a tap or swipe of a finger (it has a dead time of its own, NAV-026). */
  | { readonly type: 'Next'; readonly touch?: true }
  | { readonly type: 'Previous'; readonly touch?: true }
  | { readonly type: 'First' }
  | { readonly type: 'Last' }
  | { readonly type: 'ToggleMode' }
  | { readonly type: 'ExitPresentation' }
  | { readonly type: 'Back' }
  | { readonly type: 'Undo' }
  | { readonly type: 'Redo' }
  | { readonly type: 'ZoomBy'; readonly factor: number; readonly anchor: Point }
  /** One step, as of the zoom buttons. */
  | { readonly type: 'ZoomIn' }
  | { readonly type: 'ZoomOut' }
  | { readonly type: 'ZoomReset' }
  /** One move of two pointers: their midpoint came by (dx, dy) to `anchor`, their distance changed by `factor`. */
  | { readonly type: 'Pinch'; readonly dx: number; readonly dy: number; readonly factor: number; readonly anchor: Point }
  /** Content displacement in px (a finger moving right is positive dx). */
  | { readonly type: 'Pan'; readonly dx: number; readonly dy: number }
  | { readonly type: 'DoubleTapZoom'; readonly anchor: Point };

/** Typed command stream; components and handlers subscribe, input sources dispatch. */
@Injectable({ providedIn: 'root' })
export class CommandBus {
  private readonly subject = new Subject<Command>();
  readonly commands$: Observable<Command> = this.subject.asObservable();

  dispatch(command: Command): void {
    this.subject.next(command);
  }
}
