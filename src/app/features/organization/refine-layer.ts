import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, viewChild } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { handleAt, rectFromDrag, resizeRect } from '../../core';
import type { Handle, Point, Rect, Size } from '../../core';
import type { DocumentStore } from '../../state/document.store';
import { RefineService } from '../../state/refine.service';
import { UiStore } from '../../state/ui.store';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

/** The double arrows of image editors: what a drag of the corner or edge changes. */
const CURSORS: Readonly<Record<Handle, string>> = {
  nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize',
  n: 'ns-resize', s: 'ns-resize', w: 'ew-resize', e: 'ew-resize',
};

interface Drag {
  readonly pointerId: number;
  readonly client: Point;
  readonly start: Point;
  /** The corner or edge of the draft that is being dragged; null: a drag outside it, or the first one. */
  readonly handle: Handle | null;
  moved: boolean;
  rect: Rect | null;
}

/**
 * ORG-034: the rectangle of the refine tool on one page: a drag draws it, its corners and edges resize it, a tap outside
 * it confirms it. While a pointer moves only the element changes; the store gets the rectangle when the pointer lifts.
 */
@Component({
  selector: 'app-refine-layer',
  imports: [MatProgressSpinner],
  template: `
    <div #box class="draft" data-testid="refine-draft" hidden>
      @for (handle of handles; track handle) {
        <span class="handle" [attr.data-handle]="handle"></span>
      }
      @if (draft()?.saving) {
        <mat-spinner [diameter]="spinnerSize" />
      }
    </div>
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: auto; touch-action: none; cursor: crosshair; user-select: none; }
    .draft { position: absolute; box-sizing: border-box; border: 2px solid var(--cm-accent); color: var(--cm-accent); }
    .draft[hidden] { display: none; }
    .handle { position: absolute; width: var(--cm-refine-handle); height: var(--cm-refine-handle); transform: translate(-50%, -50%); background: var(--cm-accent); }
    .handle[data-handle^='n'] { top: 0; }
    .handle[data-handle^='s'] { top: 100%; }
    .handle[data-handle='w'], .handle[data-handle='e'] { top: 50%; }
    .handle[data-handle$='w'] { left: 0; }
    .handle[data-handle$='e'] { left: 100%; }
    .handle[data-handle='n'], .handle[data-handle='s'] { left: 50%; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-tool-layer': '' },
})
export class RefineLayer {
  readonly document = input.required<DocumentStore>();
  readonly pageIndex = input.required<number>();
  /** Page size in page points. */
  readonly size = input.required<Size>();
  /** CSS px per page point. */
  readonly scale = input.required<number>();

  protected readonly spinnerSize = TUNABLES.layout.iconSizePx;
  protected readonly handles: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  private readonly ui = inject(UiStore);
  private readonly refine = inject(RefineService);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly box = viewChild<ElementRef<HTMLElement>>('box');
  protected readonly draft = computed(() => {
    const draft = this.ui.refineDraft();
    return draft?.pageIndex === this.pageIndex() ? draft : null;
  });
  private drag: Drag | null = null;

  constructor() {
    effect(() => this.paint(this.draft()?.rect ?? null));
    // Without a rectangle the layer shows its own cursor again, wherever the pointer rests.
    effect(() => {
      if (this.draft() === null) {
        this.element.style.cursor = '';
      }
    });
    // Native listeners: a host binding would schedule change detection for every move.
    const listeners = {
      pointerdown: (event: PointerEvent) => this.onDown(event),
      pointermove: (event: PointerEvent) => this.onMove(event),
      pointerup: (event: PointerEvent) => this.onUp(event),
      pointercancel: () => this.abort(),
    };
    const entries = Object.entries(listeners) as [string, EventListener][];
    entries.forEach(([type, listener]) => this.element.addEventListener(type, listener));
    inject(DestroyRef).onDestroy(() => entries.forEach(([type, listener]) => this.element.removeEventListener(type, listener)));
  }

  private onDown(event: PointerEvent): void {
    if (this.drag !== null) {
      this.abort(); // a second finger: a pinch, not a rectangle
      return;
    }
    if (event.button !== 0 || this.ui.popup() !== null || this.ui.refineDraft()?.saving) {
      return;
    }
    // Else the browser selects text or starts a drag of its own, which cancels the pointer in the middle of a drag.
    event.preventDefault();
    const start = this.pagePoint(event);
    const handle = this.handleUnder(start);
    this.drag = { pointerId: event.pointerId, client: { x: event.clientX, y: event.clientY }, start, handle, moved: false, rect: null };
    this.element.setPointerCapture?.(event.pointerId);
  }

  private onMove(event: PointerEvent): void {
    const drag = this.drag;
    if (drag === null) {
      this.showCursor(this.pagePoint(event));
      return;
    }
    if (event.pointerId !== drag.pointerId) {
      return;
    }
    drag.moved ||= Math.hypot(event.clientX - drag.client.x, event.clientY - drag.client.y) > TUNABLES.gestures.tapMaxMovePx;
    if (!drag.moved) {
      return;
    }
    const point = this.pagePoint(event);
    const draft = this.draft();
    if (drag.handle !== null && draft !== null) {
      drag.rect = resizeRect(draft.rect, drag.handle, point, this.size());
    } else if (this.ui.refineDraft() === null) {
      drag.rect = rectFromDrag(drag.start, point, this.size());
    }
    if (drag.rect !== null) {
      this.paint(drag.rect);
    }
  }

  private onUp(event: PointerEvent): void {
    const drag = this.drag;
    if (drag === null || event.pointerId !== drag.pointerId) {
      return;
    }
    this.drag = null;
    if (!drag.moved) {
      if (drag.handle === null && !this.insideDraft(drag.start)) {
        void this.refine.confirm(this.document());
      }
      return;
    }
    const rect = drag.rect;
    const min = TUNABLES.layout.refineMinSizePx / this.scale();
    if (rect !== null && rect.width >= min && rect.height >= min) {
      this.ui.refineDraft.set({ pageIndex: this.pageIndex(), rect });
    } else {
      this.abort();
    }
  }

  private handleUnder(point: Point): Handle | null {
    const rect = this.draft()?.rect;
    return rect === undefined ? null : handleAt(rect, point, TUNABLES.layout.refineHandleSlopPx / this.scale());
  }

  /** A resize cursor over a corner or edge; with a rectangle elsewhere a plain one, as nothing can be drawn there. */
  private showCursor(point: Point): void {
    const handle = this.handleUnder(point);
    this.element.style.cursor = handle === null ? (this.draft() === null ? '' : 'default') : CURSORS[handle];
  }

  /** Drops the drag in progress and shows the draft as it was. */
  private abort(): void {
    this.drag = null;
    this.paint(this.draft()?.rect ?? null);
  }

  private insideDraft(point: Point): boolean {
    const rect = this.draft()?.rect;
    return rect !== undefined && point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
  }

  private pagePoint(event: PointerEvent): Point {
    const bounds = this.element.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) / this.scale(), y: (event.clientY - bounds.top) / this.scale() };
  }

  private paint(rect: Rect | null): void {
    const box = this.box()?.nativeElement;
    if (box === undefined) {
      return;
    }
    const scale = this.scale();
    box.hidden = rect === null;
    if (rect !== null) {
      Object.assign(box.style, {
        left: `${rect.x * scale}px`,
        top: `${rect.y * scale}px`,
        width: `${rect.width * scale}px`,
        height: `${rect.height * scale}px`,
      });
    }
  }
}
