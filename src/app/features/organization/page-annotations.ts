import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, untracked } from '@angular/core';

import { STAMP_SHAPES } from '../../../config/stamp-shapes';
import { TEXT_METRICS } from '../../../config/text-metrics';
import { TUNABLES } from '../../../config/tunables';
import { fitScaleToPixelCap, pageComposition, placeStamps, placeStrokes, placeTexts, tilesCovering } from '../../core';
import type { PlacedStamp, PlacedStroke, PlacedText, Rect, Size } from '../../core';
import { DEVICE_INFO } from '../../ports/device-info';
import type { DocumentStore } from '../../state/document.store';
import { drawPlaced } from '../slides/ink-draw';
import type { InkKind } from '../slides/ink-draw';
import { drawStamps } from '../slides/stamp-draw';
import { drawTexts } from '../slides/text-draw';

/** What one layer of a page shows, in page units. */
interface Marks {
  readonly strokes: readonly PlacedStroke[];
  readonly texts: readonly PlacedText[];
  readonly stamps: readonly PlacedStamp[];
}

interface Tile {
  readonly rect: Rect;
  readonly canvas: HTMLCanvasElement;
}

const KEY_SEPARATOR = '|';
const NOTHING_HIDDEN: ReadonlySet<string> = new Set();

/**
 * ANN-062: one layer of the annotations of one page: the highlighter strokes, or the pen strokes with the texts
 * and stamps. Tiled like the page (NFR-007) and drawn at the settled scale, shown scaled until the zoom settles. A canvas
 * is drawn when it appears and again when the annotations or the settled scale change, never for scrolling; a page without
 * annotations of the layer has none. Canvases are managed imperatively.
 */
@Component({
  selector: 'app-page-annotations',
  template: '',
  styles: ':host { position: absolute; inset: 0; overflow: hidden; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageAnnotations {
  readonly kind = input.required<InkKind>();
  readonly document = input.required<DocumentStore>();
  readonly pageIndex = input.required<number>();
  /** Page size in display space. */
  readonly pageSize = input.required<Size>();
  readonly settledScale = input.required<number>();
  readonly liveScale = input.required<number>();
  /** Part of the page to cover, page-local CSS px at the live scale. */
  readonly visibleRect = input.required<Rect>();
  /** Ids to leave out: what the eraser or a drag has taken, and the text being written. */
  readonly hidden = input<ReadonlySet<string>>(NOTHING_HIDDEN);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly device = inject(DEVICE_INFO);
  private readonly tiles = new Map<string, Tile>();
  /** What the canvases show; other marks or another scale make them all stale. */
  private shown: { readonly marks: Marks; readonly scale: number } | null = null;

  /** The hidden ones of this page, as one value: a page that holds none of them is not drawn anew. */
  private readonly hiddenHere = computed(() => {
    const hidden = this.hidden();
    const doc = this.document();
    const page = this.pageIndex();
    return hidden.size === 0 ? '' : [...doc.strokesOfPage(page), ...doc.textsOfPage(page), ...doc.stampsOfPage(page)].filter(({ id }) => hidden.has(id)).map(({ id }) => id).join(KEY_SEPARATOR);
  });

  private readonly marks = computed<Marks>(() => {
    const doc = this.document();
    const pageIndex = this.pageIndex();
    const composition = pageComposition(pageIndex, this.pageSize());
    const box = doc.pageInfos()[pageIndex]?.box;
    const boxOfPage = () => box;
    const highlighter = this.kind() === 'highlighter';
    const hidden = new Set(this.hiddenHere().split(KEY_SEPARATOR));
    const shown = <T extends { readonly id: string }>(notes: readonly T[]): readonly T[] => notes.filter(({ id }) => !hidden.has(id));
    return {
      strokes: placeStrokes(composition, (page) => shown(doc.strokesOfPage(page)), boxOfPage).filter(({ stroke }) => stroke.multiply === highlighter),
      texts: highlighter ? [] : placeTexts(composition, (page) => shown(doc.textsOfPage(page)), boxOfPage, TEXT_METRICS),
      stamps: highlighter ? [] : placeStamps(composition, (page) => shown(doc.stampsOfPage(page)), boxOfPage, STAMP_SHAPES),
    };
  });

  constructor() {
    effect(() => {
      const marks = this.marks();
      const pageSize = this.pageSize();
      const settled = this.settledScale();
      const live = this.liveScale();
      const visible = this.visibleRect();
      untracked(() => this.reconcile(marks, pageSize, settled, live, visible));
    });
    inject(DestroyRef).onDestroy(() => this.releaseAll());
  }

  private reconcile(marks: Marks, pageSize: Size, settled: number, live: number, visible: Rect): void {
    if (this.shown?.marks !== marks || this.shown.scale !== settled) {
      this.releaseAll();
      this.shown = { marks, scale: settled };
    }
    if (settled <= 0 || live <= 0 || marks.strokes.length + marks.texts.length + marks.stamps.length === 0) {
      return;
    }
    const factor = settled / live;
    const covered = { x: visible.x * factor, y: visible.y * factor, width: visible.width * factor, height: visible.height * factor };
    const wanted = new Map(
      tilesCovering(covered, { width: pageSize.width * settled, height: pageSize.height * settled }, TUNABLES.resources.tileSizePx).map(
        (rect) => [[rect.x, rect.y, rect.width, rect.height].join(KEY_SEPARATOR), rect],
      ),
    );
    for (const key of [...this.tiles.keys()]) {
      if (!wanted.has(key)) {
        this.release(key);
      }
    }
    for (const [key, rect] of wanted) {
      if (!this.tiles.has(key)) {
        this.tiles.set(key, this.draw(marks, rect, settled));
      }
    }
    const ratio = live / settled;
    for (const { rect, canvas } of this.tiles.values()) {
      canvas.style.left = `${rect.x * ratio}px`;
      canvas.style.top = `${rect.y * ratio}px`;
      canvas.style.width = `${rect.width * ratio}px`;
      canvas.style.height = `${rect.height * ratio}px`;
    }
  }

  private draw(marks: Marks, rect: Rect, scale: number): Tile {
    const canvas = this.host.ownerDocument.createElement('canvas');
    canvas.style.position = 'absolute';
    const dpr = Math.min(this.device.devicePixelRatio(), TUNABLES.resources.devicePixelRatioCap);
    const pxPerCss = fitScaleToPixelCap(rect.width, rect.height, dpr, TUNABLES.resources.maxCanvasPixels);
    canvas.width = Math.max(1, Math.round(rect.width * pxPerCss));
    canvas.height = Math.max(1, Math.round(rect.height * pxPerCss));
    this.host.appendChild(canvas);
    const context = canvas.getContext('2d');
    if (context) {
      const origin = { x: rect.x / scale, y: rect.y / scale };
      const pxPerUnit = scale * pxPerCss;
      drawPlaced(context, marks.strokes, origin, pxPerUnit, this.kind(), NOTHING_HIDDEN);
      drawTexts(context, marks.texts, origin, pxPerUnit, TEXT_METRICS);
      drawStamps(context, marks.stamps, origin, pxPerUnit);
    }
    return { rect, canvas };
  }

  private releaseAll(): void {
    for (const key of [...this.tiles.keys()]) {
      this.release(key);
    }
  }

  private release(key: string): void {
    const tile = this.tiles.get(key);
    if (tile) {
      this.tiles.delete(key);
      tile.canvas.width = 0;
      tile.canvas.height = 0;
      tile.canvas.remove();
    }
  }
}
