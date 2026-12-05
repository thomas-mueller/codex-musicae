import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';

const ROWS = 'app-file-item';
/** FIL-053: these keep their own actions; a press on them starts no move. */
const OWN_ACTIONS = '.marker, .send, .close';

/** One press on a row: pending until the long press, then moving; `done` waits for the release after a cancel. */
interface Press {
  readonly pointerId: number;
  readonly row: HTMLElement;
  readonly startX: number;
  startY: number;
  y: number;
  state: 'pending' | 'moving' | 'done';
  rows: readonly HTMLElement[];
  from: number;
  to: number;
  height: number;
  startScroll: number;
}

/**
 * The file list, in which a long press (UIX-022: also a held mouse button) takes a row in hand; dragging moves it, releasing
 * drops it there. The host is the element that scrolls. The pointer is tracked with native listeners and the rows are moved
 * by their styles only, so nothing of it passes Angular; the session store gets the new place on the drop. A move neither
 * changes the current file nor closes the list. FIL-053
 */
@Directive({ selector: '[appFileReorder]' })
export class FileReorderDirective {
  private readonly list = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  private press: Press | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private frame: number | undefined;
  /** The click that ends a move is not a choice of a file. */
  private swallowClick = false;

  constructor() {
    const listeners: readonly (readonly [string, (event: Event) => void, AddEventListenerOptions?])[] = [
      ['pointerdown', (e) => this.onDown(e as PointerEvent)],
      ['pointermove', (e) => this.onMove(e as PointerEvent)],
      ['pointerup', (e) => this.onUp(e as PointerEvent)],
      ['pointercancel', (e) => this.onCancel(e as PointerEvent)],
      ['pointerleave', (e) => this.onLeave(e as PointerEvent)],
      // the browser must not scroll the list with the finger that holds a row
      ['touchmove', (e) => this.press?.state === 'moving' && e.preventDefault(), { passive: false }],
      ['click', (e) => this.onClick(e), { capture: true }],
    ];
    for (const [type, listener, options] of listeners) {
      this.list.addEventListener(type, listener, options);
    }
    inject(DestroyRef).onDestroy(() => {
      for (const [type, listener, options] of listeners) {
        this.list.removeEventListener(type, listener, options);
      }
      this.end();
    });
  }

  private onDown(event: PointerEvent): void {
    if (this.press !== null) {
      return; // a further finger
    }
    this.swallowClick = false;
    const target = event.target as Element;
    const row = target.closest<HTMLElement>(ROWS);
    if (event.button > 0 || row === null || target.closest(OWN_ACTIONS) !== null) {
      return;
    }
    this.press = {
      pointerId: event.pointerId, row, startX: event.clientX, startY: event.clientY, y: event.clientY,
      state: 'pending', rows: [], from: 0, to: 0, height: 0, startScroll: 0,
    };
    this.timer = setTimeout(() => this.take(), TUNABLES.layout.longPressMs);
  }

  private take(): void {
    const press = this.press;
    if (press === null) {
      return;
    }
    press.rows = Array.from(this.list.querySelectorAll<HTMLElement>(ROWS));
    press.from = press.to = press.rows.indexOf(press.row);
    press.height = press.row.getBoundingClientRect().height;
    press.startY = press.y;
    press.startScroll = this.list.scrollTop;
    press.state = 'moving';
    this.list.setPointerCapture?.(press.pointerId);
    this.list.classList.add('reordering');
    press.row.classList.add('moving');
    this.ui.cancelFileMove = () => this.putBack();
    this.scrollAtEdge();
  }

  private onMove(event: PointerEvent): void {
    const press = this.press;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    press.y = event.clientY;
    if (press.state === 'moving') {
      this.follow();
    } else if (press.state === 'pending' && Math.hypot(event.clientX - press.startX, event.clientY - press.startY) > TUNABLES.gestures.tapMaxMovePx) {
      this.end(); // a swipe: it scrolls the list
    }
  }

  private onUp(event: PointerEvent): void {
    const press = this.press;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    const { state, from, to } = press;
    const id = this.session.tabs()[from]?.id;
    this.end();
    if (state === 'pending') {
      return; // a tap: the row does what a tap does
    }
    this.swallowClick = true;
    setTimeout(() => (this.swallowClick = false)); // the click, if any, comes before this
    if (state === 'moving' && to !== from && id !== undefined) {
      this.session.moveTab(id, to);
    }
  }

  private onCancel(event: PointerEvent): void {
    if (this.press?.pointerId === event.pointerId) {
      this.end();
    }
  }

  /** Before the long press only: a row in hand holds the pointer. */
  private onLeave(event: PointerEvent): void {
    if (this.press?.state === 'pending') {
      this.onCancel(event);
    }
  }

  private onClick(event: Event): void {
    if (this.swallowClick || this.press?.state === 'done') {
      event.preventDefault();
      event.stopPropagation();
      this.swallowClick = false;
    }
  }

  /** The row follows the pointer and the scrolling, within the list; the rows it passes move one row the other way. */
  private follow(): void {
    const press = this.press!;
    const { rows, from, height } = press;
    const moved = press.y - press.startY + this.list.scrollTop - press.startScroll;
    const offset = Math.max(-from * height, Math.min(moved, (rows.length - 1 - from) * height));
    press.to = from + (height > 0 ? Math.round(offset / height) : 0);
    rows.forEach((row, index) => {
      const shift = index === from ? offset : index > from && index <= press.to ? -height : index < from && index >= press.to ? height : 0;
      row.style.transform = shift === 0 ? '' : `translateY(${shift}px)`;
    });
  }

  private scrollAtEdge(): void {
    this.frame = requestAnimationFrame(() => {
      const press = this.press;
      if (press?.state !== 'moving') {
        return;
      }
      const { dragScrollEdgePx: edge, dragScrollPxPerFrame: step } = TUNABLES.layout;
      const { top, bottom } = this.list.getBoundingClientRect();
      const direction = press.y < top + edge ? -1 : press.y > bottom - edge ? 1 : 0;
      if (direction !== 0) {
        this.list.scrollTop += direction * step;
        this.follow();
      }
      this.scrollAtEdge();
    });
  }

  /** Escape and Back: the old order; the release that follows chooses nothing. */
  private putBack(): void {
    this.restore();
    if (this.press !== null) {
      this.press.state = 'done';
    }
  }

  private end(): void {
    clearTimeout(this.timer);
    this.restore();
    this.press = null;
  }

  private restore(): void {
    if (this.press?.state !== 'moving') {
      return;
    }
    cancelAnimationFrame(this.frame!);
    this.list.classList.remove('reordering'); // first, so that nothing slides back
    for (const row of this.press.rows) {
      row.classList.remove('moving');
      row.style.transform = '';
    }
    this.ui.cancelFileMove = null;
  }
}
