import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import type { Observable } from 'rxjs';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Semantic commands. Raw key, wheel and pointer events become these in `input/`; nothing else reads them. DEC-022 */
export type Command =
  /** `pointer`: the trigger was a tap, swipe or wheel step of a finger, pen or mouse (they share a dead time, NAV-026); keys and pedals have the other. */
  | { readonly type: 'Next'; readonly pointer?: true }
  | { readonly type: 'Previous'; readonly pointer?: true }
  | { readonly type: 'First' }
  | { readonly type: 'Last' }
  | { readonly type: 'ExitPresentation' }
  | { readonly type: 'ToggleFullScreen' }
  | { readonly type: 'Back' }
  /** NAV-038: takes back a step of the tool in use. */
  | { readonly type: 'StepBack' }
  | { readonly type: 'Undo' }
  | { readonly type: 'Redo' }
  | { readonly type: 'ZoomBy'; readonly factor: number; readonly anchor: Point }
  /** One step, as of the zoom buttons. */
  | { readonly type: 'ZoomIn' }
  | { readonly type: 'ZoomOut' }
  | { readonly type: 'ZoomReset' }
  /** One move of two pointers: their midpoint came by (dx, dy) to `anchor`, their distance changed by `factor`. */
  | { readonly type: 'Pinch'; readonly dx: number; readonly dy: number; readonly factor: number; readonly anchor: Point }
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
