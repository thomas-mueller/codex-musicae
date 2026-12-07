import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, untracked, viewChild } from '@angular/core';
import type { OnDestroy } from '@angular/core';

import { STAMP_SHAPES } from '../../../config/stamp-shapes';
import { TEXT_METRICS } from '../../../config/text-metrics';
import { TUNABLES } from '../../../config/tunables';
import { fitScaleToPixelCap, pageComposition, placeStamps, placeStrokes, placeTexts } from '../../core';
import type { Movable, Point, Rect, Size } from '../../core';
import { DrawSurfaces } from '../../input/draw-surface';
import type { DrawPlace } from '../../input/draw-surface';
import { DEVICE_INFO } from '../../ports/device-info';
import type { DocumentStore } from '../../state/document.store';
import { TextEditStore } from '../../state/text-edit.store';
import { UiStore } from '../../state/ui.store';
import { TextEditor } from '../annotation/text-editor';
import { drawPlaced } from '../slides/ink-draw';
import { LiveStrokeRenderer } from '../slides/live-stroke-renderer';
import { drawStamps } from '../slides/stamp-draw';
import { drawTexts } from '../slides/text-draw';

/** The part of the scroll content that is seen, and where it begins on the screen. */
interface Seen extends Rect {
  readonly clientX: number;
  readonly clientY: number;
}

/**
 * ANN-062: what the drawing tools need on the pages. It tells which page lies under a pointer, shows the stroke or the drag
 * on a canvas that covers the visible part of the pages, and holds the input of the text tool on the page that is written
 * on. A page is drawn on like a slide that shows just that page.
 */
@Component({
  selector: 'app-page-draw',
  imports: [TextEditor],
  template: `
    <canvas #live class="live" data-testid="page-live-canvas"></canvas>
    @if (writing()) {
      <div #writingAt class="writing">
        <app-text-editor [scale]="scale()" [lift]="lift" />
      </div>
    }
  `,
  styles: `
    /* no box of its own: the canvas is blended with the pages, which a stacking context between would stop */
    :host { display: contents; }
    .live { position: absolute; z-index: 2; pointer-events: none; }
    .writing { position: absolute; z-index: 3; pointer-events: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageDraw implements OnDestroy {
  readonly document = input.required<DocumentStore>();
  /** The element that scrolls the pages. */
  readonly scroller = input.required<HTMLElement>();
  /** The pages in the scroll content, CSS px. */
  readonly pages = input.required<readonly Rect[]>();
  /** The pages in their own units. */
  readonly pageSizes = input.required<readonly Size[]>();
  /** CSS px per page unit. */
  readonly scale = input.required<number>();
  /** The ids of what the eraser or a drag has taken, which the pages leave out. */
  readonly hidden = output<ReadonlySet<string>>();

  private readonly device = inject(DEVICE_INFO);
  private readonly ui = inject(UiStore);
  private readonly textEdit = inject(TextEditStore);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('live');
  private readonly writingAt = viewChild<ElementRef<HTMLElement>>('writingAt');
  protected readonly writing = computed(() => this.ui.tool() === 'text');
  private renderer: LiveStrokeRenderer | null = null;
  /** The item a drag shows, while one runs. */
  private dragged: { readonly id: string; readonly seen: Seen } | null = null;
  private lifted = 0;
  private detach: (() => void) | null = null;

  /** Scrolls the pages up above an on-screen keyboard, and back. */
  protected readonly lift = (px: number): void => {
    const element = this.scroller();
    const rest = element.scrollTop - this.lifted;
    element.scrollTop = rest + px;
    this.lifted = element.scrollTop - rest;
  };

  constructor() {
    const surfaces = inject(DrawSurfaces);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.detach = surfaces.attach({
        scale: this.scale,
        at: (client) => this.at(client),
        hide: (ids) => this.hidden.emit(ids),
        drag: (item, delta) => this.drag(item, delta),
        drop: () => this.drop(),
      });
    });
    // a text that is written stays on its page through zooming
    effect(() => {
      const page = this.textEdit.session()?.draft.pageIndex;
      this.pages();
      this.writingAt();
      if (page !== undefined) {
        untracked(() => this.placeEditor(page));
      }
    });
    destroyRef.onDestroy(() => {
      const canvas = this.canvas().nativeElement;
      canvas.width = 0;
      canvas.height = 0;
    });
  }

  /** Here and not as a cleanup: a gesture that ends with the surface still reports what it shows again. */
  ngOnDestroy(): void {
    this.detach?.();
  }

  private seen(): Seen {
    const element = this.scroller();
    const { left, top } = element.getBoundingClientRect();
    return { x: element.scrollLeft, y: element.scrollTop, width: element.clientWidth, height: element.clientHeight, clientX: left, clientY: top };
  }

  /** Null between the pages and outside the view. */
  private at(client: Point): DrawPlace | null {
    const seen = this.seen();
    const inView = { x: client.x - seen.clientX, y: client.y - seen.clientY };
    if (inView.x < 0 || inView.y < 0 || inView.x > seen.width || inView.y > seen.height) {
      return null;
    }
    const x = inView.x + seen.x;
    const y = inView.y + seen.y;
    const index = this.pages().findIndex((page) => x >= page.x && x <= page.x + page.width && y >= page.y && y <= page.y + page.height);
    const page = this.pages()[index];
    const size = this.pageSizes()[index];
    const scale = this.scale();
    if (!page || !size || scale <= 0) {
      return null;
    }
    if (this.writing() && !this.textEdit.editing()) {
      this.placeEditor(index); // before the tap gives the input the focus
    }
    /** Of the page's corner on the screen. */
    const origin = { x: seen.clientX + page.x - seen.x, y: seen.clientY + page.y - seen.y };
    /** Of the page's corner from the corner of the canvas, in page units. */
    const offset = { x: (page.x - seen.x) / scale, y: (page.y - seen.y) / scale };
    return {
      composition: pageComposition(index, size),
      pxPerUnit: scale,
      toUnits: (at) => ({ x: (at.x - origin.x) / scale, y: (at.y - origin.y) / scale }),
      live: {
        begin: (style) => {
          this.cover(seen);
          this.live().begin(style);
        },
        add: (points) => this.live().add(points.map((point) => ({ x: point.x + offset.x, y: point.y + offset.y }))),
        clear: () => this.live().clear(),
      },
    };
  }

  /** Lays the canvas over what is seen. */
  private cover(seen: Seen): void {
    const canvas = this.canvas().nativeElement;
    canvas.style.left = `${seen.x}px`;
    canvas.style.top = `${seen.y}px`;
    const dpr = Math.min(this.device.devicePixelRatio(), TUNABLES.resources.devicePixelRatioCap);
    const pxPerCss = fitScaleToPixelCap(seen.width, seen.height, dpr, TUNABLES.resources.maxCanvasPixels);
    this.live().resize(
      Math.max(1, Math.round(seen.width * pxPerCss)),
      Math.max(1, Math.round(seen.height * pxPerCss)),
      `${seen.width}px`,
      `${seen.height}px`,
      this.scale() * pxPerCss,
    );
  }

  /** Draws the dragged one `delta` page units from its place, which stays empty. */
  private drag(item: Movable, delta: Point): void {
    const index = item.note.pageIndex;
    const page = this.pages()[index];
    const size = this.pageSizes()[index];
    if (!page || !size) {
      return;
    }
    if (this.dragged?.id !== item.note.id) {
      this.dragged = { id: item.note.id, seen: this.seen() };
      this.cover(this.dragged.seen);
      this.hidden.emit(new Set([item.note.id]));
    }
    const { seen } = this.dragged;
    const scale = this.scale();
    const origin = { x: -delta.x - (page.x - seen.x) / scale, y: -delta.y - (page.y - seen.y) / scale };
    const composition = pageComposition(index, size);
    const box = this.document().pageInfos()[index]?.box;
    const boxOfPage = () => box;
    this.live().show((context, pxPerUnit) => {
      if (item.kind === 'text') {
        drawTexts(context, placeTexts(composition, () => [item.note], boxOfPage, TEXT_METRICS), origin, pxPerUnit, TEXT_METRICS);
      } else if (item.kind === 'stamp') {
        drawStamps(context, placeStamps(composition, () => [item.note], boxOfPage, STAMP_SHAPES), origin, pxPerUnit);
      } else {
        drawPlaced(context, placeStrokes(composition, () => [item.note], boxOfPage), origin, pxPerUnit, item.note.multiply ? 'highlighter' : 'pen', new Set());
      }
    });
  }

  private drop(): void {
    this.dragged = null;
    this.live().clear();
    this.hidden.emit(new Set());
  }

  private placeEditor(index: number): void {
    const element = this.writingAt()?.nativeElement;
    const page = this.pages()[index];
    if (element && page) {
      element.style.left = `${page.x}px`;
      element.style.top = `${page.y}px`;
      element.style.width = `${page.width}px`;
      element.style.height = `${page.height}px`;
    }
  }

  private live(): LiveStrokeRenderer {
    this.renderer ??= new LiveStrokeRenderer(this.canvas().nativeElement);
    return this.renderer;
  }
}
