import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, untracked, viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { STAMP_SHAPES } from '../../../config/stamp-shapes';
import { TEXT_METRICS } from '../../../config/text-metrics';
import { TUNABLES } from '../../../config/tunables';
import { composeSlide, fitScale, fitScaleToPixelCap, markersOnSlide, pictureWidth, placeStamps, placeStrokes, placeTexts, tilesCovering } from '../../core';
import type { Movable, Point, Rect, Size, SlideComposition, SlideContent, SlidePlan, ViewState } from '../../core';
import { InkInput } from '../../input/ink-input';
import { MoveInput } from '../../input/move-input';
import { TextEditor } from '../annotation/text-editor';
import { DEVICE_INFO } from '../../ports/device-info';
import { AspectRatioService } from '../../state/aspect-ratio.service';
import { CLOCK } from '../../state/clock';
import type { DocumentStore } from '../../state/document.store';
import { BitmapCache } from '../../state/bitmap-cache';
import { RegionRenderer } from '../../state/region-renderer';
import { ResourceGovernor } from '../../state/resource-governor';
import { Scheduler } from '../../state/scheduler';
import { SlideNavStore } from '../../state/slide-nav.store';
import { MarkDisplayStore } from '../../state/mark-display.store';
import { SessionStore } from '../../state/session.store';
import { TileProbe } from '../../state/tile-probe';
import type { TileLayerReport } from '../../state/tile-probe';
import { TextEditStore } from '../../state/text-edit.store';
import { UiStore } from '../../state/ui.store';
import { documentMarkers } from '../organization/document-markers';
import { MarkMarkers } from '../organization/mark-markers';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatTooltip } from '@angular/material/tooltip';
import { drawBackground, drawComposition, drawOverlays, drawPiece } from './draw-composition';
import { drawPlaced } from './ink-draw';
import { drawStamps } from './stamp-draw';
import { drawTexts } from './text-draw';
import { InkLayer } from './ink-layer';
import { LiveStrokeRenderer } from './live-stroke-renderer';
import { StrokeCursor } from './stroke-cursor';
import { StrokePreview } from './stroke-preview';
import { tileComposition } from './tile-composition';

const KEY_SEPARATOR = '|';

/** A piece kept until the slide is painted. */
interface HeldPiece {
  readonly bitmap: ImageBitmap | null;
  readonly release: () => void;
}

/**
 * NFR-022: a copy of its own, taken the moment a piece arrives, because the cache may close its bitmap before the other
 * pieces of the slide are there. Where bitmaps cannot be copied, the bitmap of the cache, which is never closed here.
 */
async function holdPiece(piece: ImageBitmap | null): Promise<HeldPiece> {
  if (!piece || typeof createImageBitmap !== 'function') {
    return { bitmap: piece, release: () => undefined };
  }
  const copy = await createImageBitmap(piece).catch(() => null);
  return { bitmap: copy, release: () => copy?.close() };
}

/** What the tile layer was filled with. */
interface ShownTiles {
  readonly doc: DocumentStore;
  readonly composition: SlideComposition;
  /** CSS px per slide unit at fit zoom: the tiles are placed with it. */
  readonly scale: number;
  readonly zoomedScale: number;
  readonly tiles: readonly { readonly rect: Rect; readonly canvas: HTMLCanvasElement; readonly complete: boolean }[];
}

/**
 * Annotation mode: the current slide as one canvas, fitted into the stage (SLD-010, SLD-011). The pieces are fetched
 * first and drawn at once, so the previous slide stays visible until the new one is complete. The canvas is managed
 * imperatively; nothing here is per pointer event.
 */
@Component({
  selector: 'app-slide-view',
  imports: [MatIcon, MatProgressSpinner, MatTooltip, TranslocoPipe, MarkMarkers, StrokeCursor, StrokePreview, TextEditor],
  template: `
    <div #slide class="slide" data-testid="slide" [hidden]="composition() === null">
      <canvas #canvas data-testid="slide-canvas"></canvas>
      <div #tiles class="tiles" data-testid="slide-tiles"></div>
      <canvas #inkHighlighter class="ink highlighter" data-testid="ink-highlighter-canvas"></canvas>
      <canvas #ink class="ink" data-testid="ink-canvas"></canvas>
      <div #inkSharp class="ink-sharp" data-testid="ink-sharp"></div>
      <canvas #live class="live" data-testid="live-canvas"></canvas>
      @if (slideMarks(); as marks) {
        <!-- MRK-027: shown only, so strokes and gestures go through -->
        <app-mark-markers inert [markers]="marks.markers" [scale]="displayScale()" [size]="marks.size" />
      }
      @if (writing()) {
        <app-text-editor [composition]="composition()" [scale]="displayScale()" />
      }
    </div>
    @if (ratioHighlight(); as highlight) {
      <div class="ratio-highlight" data-testid="ratio-highlight" [style.width.px]="highlight.width" [style.height.px]="highlight.height">
        <span [textContent]="highlight.value"></span>
      </div>
    }
    <app-stroke-preview />
    <app-stroke-cursor />
    @if (composition() === null) {
      @if (document().detectionComplete()) {
        <span class="empty" role="img" data-testid="slide-empty-error" [attr.aria-label]="'a11y.noSystems' | transloco" [matTooltip]="'tooltip.noSystems' | transloco">
          <mat-icon svgIcon="error" />
        </span>
      } @else {
        <mat-spinner class="empty" data-testid="slide-empty-processing" [diameter]="spinnerSize" [attr.aria-label]="'a11y.processing' | transloco" />
      }
    }
  `,
  styles: `
    :host { position: relative; display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; overflow: hidden; }
    .slide { position: relative; flex: none; transform-origin: center; }
    .ratio-highlight { position: absolute; display: flex; align-items: center; justify-content: center; box-sizing: border-box; pointer-events: none; border: var(--cm-ratio-highlight-line) solid var(--cm-accent); }
    .ratio-highlight span { background: var(--cm-accent); color: var(--cm-on-accent); padding: var(--cm-chip-padding); border-radius: var(--cm-chip-radius); }
    canvas { display: block; }
    .tiles { position: absolute; inset: 0; pointer-events: none; }
    .ink, .ink-sharp, .live { position: absolute; inset: 0; pointer-events: none; }
    .ink.highlighter { mix-blend-mode: multiply; }
    .live { display: block; }
    .empty { display: inline-flex; color: var(--cm-on-canvas, inherit); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SlideView {
  readonly document = input.required<DocumentStore>();

  protected readonly spinnerSize = TUNABLES.layout.iconSizePx;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly slideElement = viewChild.required<ElementRef<HTMLElement>>('slide');
  private readonly tilesElement = viewChild.required<ElementRef<HTMLElement>>('tiles');
  private readonly liveCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('live');
  private readonly inkInput = inject(InkInput);
  private readonly moveInput = inject(MoveInput);
  private readonly inkHighlighterCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('inkHighlighter');
  private readonly inkCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('ink');
  private readonly inkSharpHost = viewChild.required<ElementRef<HTMLElement>>('inkSharp');
  private liveRenderer: LiveStrokeRenderer | null = null;
  private inkLayer: InkLayer | null = null;
  /** What the canvases show right now: ink is always placed with this, never with a composition that is still loading. */
  private painted: { doc: DocumentStore; composition: SlideComposition } | null = null;
  private hiddenStrokes: ReadonlySet<string> = new Set();
  private cancelInkSettle: (() => void) | null = null;
  private readonly scheduler = inject(Scheduler);
  private readonly regions = inject(RegionRenderer);
  private readonly bitmaps = inject(BitmapCache);
  private readonly governor = inject(ResourceGovernor);
  private readonly device = inject(DEVICE_INFO);
  private readonly clock = inject(CLOCK);
  private readonly nav = inject(SlideNavStore);
  private controller: AbortController | null = null;
  private generation = 0;
  private tileController: AbortController | null = null;
  private tileGeneration = 0;
  private cancelSettle: (() => void) | null = null;
  /** The scheduler's view key of the slide on display: set when the slide is rendered, shared by its zoom tiles. */
  private viewKey = '';
  private shownTiles: ShownTiles | null = null;
  /** TST-017: what is being rendered, for the probe only. */
  private basePending = false;
  private baseMissing = 0;
  private tilesPending = false;

  private readonly plan = computed<SlidePlan | null>(() => {
    const doc = this.document();
    return doc.slides()[doc.currentSlideIndex()] ?? null;
  });
  private readonly pageSizes = computed(() => this.document().pageInfos().map((p) => ({ width: p.width, height: p.height })));
  /** SLD-007..SLD-009, SLD-029: widened to the stage where the stage is wider than the slide. */
  protected readonly composition = computed(
    () => {
      const plan = this.plan();
      return plan ? this.compose(plan, this.displayScale()) : null;
    },
    // Detection results of other pages recompute it without changing it; a render would cancel the running detection task.
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  private readonly ui = inject(UiStore);
  private readonly textEdit = inject(TextEditStore);
  /** The input of the text tool is there for as long as the tool is. */
  protected readonly writing = computed(() => this.ui.mode() === 'annotation' && this.ui.tool() === 'text');
  /** The text that is being changed: not drawn while its input shows it. */
  private readonly editedText = computed(() => this.textEdit.session()?.draft.before?.id);
  /** The width of the stage as last measured; while a text is written a lower stage is an on-screen keyboard. */
  private stageWidth = 0;
  private readonly markDisplay = inject(MarkDisplayStore);
  private readonly session = inject(SessionStore);
  /** MRK-027, MRK-028: the marker chips of the slide, in annotation mode with the setting on; never in presentation mode. */
  protected readonly slideMarks = computed(() => {
    const composition = this.composition();
    const scale = this.displayScale();
    if (this.ui.mode() !== 'annotation' || !this.markDisplay.marksWhileAnnotating() || composition === null || scale <= 0) {
      return null;
    }
    const markers = markersOnSlide(documentMarkers(this.document(), this.session), composition.contents);
    return { markers, size: { width: composition.width * scale, height: composition.height * scale } };
  });
  private readonly aspect = inject(AspectRatioService);
  /** SLD-022: the largest rectangle of the new ratio in the stage, with the ratio, shortly after a change. */
  protected readonly ratioHighlight = computed(() => {
    const ratio = this.aspect.highlighted();
    const stage = this.nav.stage();
    if (this.ui.mode() !== 'annotation' || ratio === null || stage.width <= 0 || stage.height <= 0) {
      return null;
    }
    const scale = fitScale({ width: ratio, height: 1 }, stage, 'contain');
    return { width: ratio * scale, height: scale, value: ratio.toFixed(TUNABLES.aspectRatio.roundDecimals) };
  });
  /** SLD-010, SLD-011: CSS px per slide unit; equal for all normal slides because their width is equal. */
  protected readonly displayScale = computed(() => {
    const plan = this.plan();
    const stage = this.nav.stage();
    return plan && stage.width > 0 && stage.height > 0 ? fitScale({ width: plan.width, height: plan.height }, stage, 'contain') : 0;
  });

  private compose(plan: SlidePlan, scale: number): SlideComposition {
    return composeSlide(plan, this.document().geoms(), this.pageSizes(), pictureWidth(plan, this.nav.stage().width, scale));
  }

  constructor() {
    effect(() => {
      const doc = this.document();
      const composition = this.composition();
      const scale = this.displayScale();
      const index = doc.currentSlideIndex();
      untracked(() => this.render(doc, composition, scale, index));
    });
    // SLD-018: the view is a CSS transform at once; the sharp tiles follow once it has settled.
    effect(() => {
      const { zoom, panX, panY } = this.document().slideView();
      this.slideElement().nativeElement.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    });
    effect(() => {
      const doc = this.document();
      const view = doc.slideView();
      const composition = this.composition();
      const scale = this.displayScale();
      const stage = this.nav.stage();
      // Another slide index renders anew under another view key, also where the slide looks the same: the tiles follow.
      doc.currentSlideIndex();
      untracked(() => {
        this.scheduleTiles(doc, view, composition, scale, stage);
        this.scheduleSharpInk(view, composition, scale, stage);
      });
    });
    // ANN-012: the ink follows the strokes, texts and stamps of the document (add, erase, undo, redo); a text being written is hidden.
    effect(() => {
      this.document().strokes();
      this.document().texts();
      this.document().stamps();
      this.editedText();
      untracked(() => this.redrawInk());
    });
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(inject(TileProbe).register(() => this.report()));
    afterNextRender(() => {
      const measure = (): void => this.measure();
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(this.host);
        destroyRef.onDestroy(() => observer.disconnect());
      }
    });
    // ANN-011: the live layer of a stroke being drawn; the stroke input draws into it.
    afterNextRender(() => destroyRef.onDestroy(this.inkInput.attach({ composition: () => this.composition(), live: this.live(), hideStrokes: (ids) => this.hideStrokes(ids) })));
    // ANN-051: a text or stamp being dragged is shown on the live layer.
    afterNextRender(() => destroyRef.onDestroy(this.moveInput.attach({ drag: (item, delta) => this.drag(item, delta), drop: () => this.drop() })));
    destroyRef.onDestroy(() => {
      this.cancelSettle?.();
      this.cancelInkSettle?.();
      this.controller?.abort();
      this.tileController?.abort();
    });
  }

  /** TST-017: the slide and its zoom tiles as they are on screen; reads only. */
  private report(): TileLayerReport | null {
    const doc = this.document();
    const composition = this.composition();
    const scale = this.displayScale();
    if (!composition || scale <= 0) {
      return null;
    }
    const { zoom } = doc.slideView();
    const origin = this.slideElement().nativeElement.getBoundingClientRect();
    const shown = this.shownTiles;
    const current = shown?.doc === doc && shown.composition === composition && shown.zoomedScale === scale * zoom;
    return {
      kind: 'slide',
      pageIndex: null,
      origin,
      viewport: this.host.getBoundingClientRect(),
      unitPx: origin.width / composition.width,
      tiled: zoom > 1,
      pending: this.basePending || this.tilesPending || this.cancelSettle !== null,
      missing: this.baseMissing,
      tiles: (shown?.tiles ?? []).map(({ rect, canvas, complete }) => ({
        rect,
        box: canvas.getBoundingClientRect(),
        bitmapWidth: canvas.width,
        bitmapHeight: canvas.height,
        current,
        drawn: complete,
        pending: false,
      })),
    };
  }

  /**
   * While a text is written, the slide is not laid out anew for a stage that only got lower (an on-screen keyboard); a
   * change of the width (the device was turned) confirms the text and lays out.
   */
  private measure(): void {
    const size = { width: this.host.clientWidth, height: this.host.clientHeight };
    if (this.textEdit.editing()) {
      if (size.width === this.stageWidth && size.height < this.nav.stage().height) {
        return;
      }
      if (size.width !== this.stageWidth) {
        this.textEdit.commit();
      }
    }
    this.stageWidth = size.width;
    this.nav.stage.set(size);
  }

  private render(doc: DocumentStore, composition: ReturnType<SlideView['composition']>, scale: number, index: number): void {
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    const generation = ++this.generation;
    this.basePending = false;
    if (!composition || scale <= 0) {
      return;
    }
    this.basePending = true;
    const viewKey = [doc.tabId, 'slide', index, scale].join(KEY_SEPARATOR);
    this.viewKey = viewKey;
    this.scheduler.setViewKey(viewKey);
    const pieces = composition.contents.map((content) => this.fetchPiece(doc, content, scale, 'visible', controller.signal, viewKey).then(holdPiece));
    void Promise.all(pieces).then((held) => {
      if (generation === this.generation && !controller.signal.aborted) {
        const bitmaps = held.map((piece) => piece.bitmap);
        this.basePending = false;
        this.baseMissing = bitmaps.filter((bitmap) => bitmap === null).length;
        this.paint(composition, bitmaps, scale);
        this.prefetch(doc, index, controller.signal);
      }
      held.forEach((piece) => piece.release());
    });
  }

  /** The backing store is resized only now: resizing clears a canvas, and the old slide must stay until this one is complete. */
  private paint(composition: NonNullable<ReturnType<SlideView['composition']>>, bitmaps: ReadonlyArray<ImageBitmap | null>, scale: number): void {
    const canvas = this.canvas().nativeElement;
    const dpr = Math.min(this.device.devicePixelRatio(), TUNABLES.resources.devicePixelRatioCap);
    const pxPerUnit = fitScaleToPixelCap(composition.width, composition.height, scale * dpr, TUNABLES.resources.maxCanvasPixels);
    canvas.width = Math.max(1, Math.round(composition.width * pxPerUnit));
    canvas.height = Math.max(1, Math.round(composition.height * pxPerUnit));
    const width = `${composition.width * scale}px`;
    const height = `${composition.height * scale}px`;
    canvas.style.width = width;
    canvas.style.height = height;
    this.slideElement().nativeElement.style.width = width;
    this.slideElement().nativeElement.style.height = height;
    this.live().resize(canvas.width, canvas.height, width, height, pxPerUnit); // same geometry, so ink lines up with the page
    this.ink().resize(canvas.width, canvas.height, width, height, pxPerUnit);
    const context = canvas.getContext('2d');
    if (context) {
      drawComposition(context, composition, bitmaps, pxPerUnit);
    }
    this.painted = { doc: this.document(), composition };
    this.redrawInk();
  }

  private ink(): InkLayer {
    this.inkLayer ??= new InkLayer(
      { highlighter: this.inkHighlighterCanvas().nativeElement, pen: this.inkCanvas().nativeElement },
      this.inkSharpHost().nativeElement,
    );
    return this.inkLayer;
  }

  /** Strokes, texts and stamps of the pages on the painted slide, in every placement (repeated systems show them again). */
  private redrawInk(): void {
    const doc = this.document();
    if (this.painted?.doc !== doc) {
      return;
    }
    const placed = placeStrokes(this.painted.composition, (page) => doc.strokesOfPage(page), (page) => doc.pageInfos()[page]?.box);
    const edited = this.editedText();
    const hidden = this.hiddenStrokes;
    const texts = placeTexts(this.painted.composition, (page) => doc.textsOfPage(page).filter((note) => note.id !== edited && !hidden.has(note.id)), (page) => doc.pageInfos()[page]?.box, TEXT_METRICS);
    const stamps = placeStamps(this.painted.composition, (page) => doc.stampsOfPage(page).filter((note) => !hidden.has(note.id)), (page) => doc.pageInfos()[page]?.box, STAMP_SHAPES);
    this.ink().setContent(placed, this.hiddenStrokes, texts, stamps);
  }

  /** Draws the dragged one `delta` from every place it is shown at, and leaves those places empty. */
  private drag(item: Movable, delta: Point): void {
    const painted = this.painted;
    if (!painted) {
      return;
    }
    if (!this.hiddenStrokes.has(item.note.id)) {
      this.hideStrokes(new Set([item.note.id]));
    }
    const boxOfPage = (page: number) => painted.doc.pageInfos()[page]?.box;
    const origin = { x: -delta.x, y: -delta.y };
    this.live().show((context, pxPerUnit) => {
      if (item.kind === 'text') {
        const placed = placeTexts(painted.composition, (page) => (page === item.note.pageIndex ? [item.note] : []), boxOfPage, TEXT_METRICS);
        drawTexts(context, placed, origin, pxPerUnit, TEXT_METRICS);
      } else if (item.kind === 'stamp') {
        const placed = placeStamps(painted.composition, (page) => (page === item.note.pageIndex ? [item.note] : []), boxOfPage, STAMP_SHAPES);
        drawStamps(context, placed, origin, pxPerUnit);
      } else {
        const placed = placeStrokes(painted.composition, (page) => (page === item.note.pageIndex ? [item.note] : []), boxOfPage);
        drawPlaced(context, placed, origin, pxPerUnit, item.note.multiply ? 'highlighter' : 'pen', new Set());
      }
    });
  }

  private drop(): void {
    this.live().clear();
    this.hideStrokes(new Set());
  }

  /** The eraser and a drag hide what they have taken at once; the model changes when the pointer is released. */
  private hideStrokes(ids: ReadonlySet<string>): void {
    this.hiddenStrokes = ids;
    this.redrawInk();
  }

  /** NFR-002: at zoom > 1 the ink is redrawn at the zoomed scale for the visible part, once the view has settled. */
  private scheduleSharpInk(view: ViewState, composition: SlideComposition | null, scale: number, stage: Size): void {
    this.cancelInkSettle?.();
    this.cancelInkSettle = null;
    this.ink().hideSharp();
    if (view.zoom <= 1 || !composition || scale <= 0) {
      return;
    }
    this.cancelInkSettle = this.clock.schedule(TUNABLES.rendering.zoomSettleMs, () => {
      this.cancelInkSettle = null;
      const zoomedScale = scale * view.zoom;
      const visible = this.visibleZoomedRect(view, composition, scale, stage);
      if (visible) {
        const dpr = Math.min(this.device.devicePixelRatio(), TUNABLES.resources.devicePixelRatioCap);
        const region: Rect = { x: visible.x / zoomedScale, y: visible.y / zoomedScale, width: visible.width / zoomedScale, height: visible.height / zoomedScale };
        this.ink().showSharp(region, scale, zoomedScale, dpr);
      }
    });
  }

  /** The part of the zoomed slide that is inside the stage, in zoomed CSS px measured from the slide's top-left; null if none. */
  private visibleZoomedRect(view: ViewState, composition: SlideComposition, scale: number, stage: Size): Rect | null {
    const zoomed = { width: composition.width * scale * view.zoom, height: composition.height * scale * view.zoom };
    const left = stage.width / 2 + view.panX - zoomed.width / 2;
    const top = stage.height / 2 + view.panY - zoomed.height / 2;
    const x0 = Math.max(0, -left);
    const y0 = Math.max(0, -top);
    const x1 = Math.min(zoomed.width, stage.width - left);
    const y1 = Math.min(zoomed.height, stage.height - top);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
  }

  private live(): LiveStrokeRenderer {
    this.liveRenderer ??= new LiveStrokeRenderer(this.liveCanvas().nativeElement);
    return this.liveRenderer;
  }

  /** NFR-003, NFR-004: warm the cache for the neighbors; without a view key, because those would be dropped as stale. */
  private prefetch(doc: DocumentStore, index: number, signal: AbortSignal): void {
    const stage = this.nav.stage();
    const slides = doc.slides();
    // NFR-027: only as many neighbors as fit into the cache budget together with the displayed slide, so a prefetch never evicts it.
    const current = slides[index];
    const slideBytes = current
      ? this.compose(current, fitScale({ width: current.width, height: current.height }, stage, 'contain')).contents.reduce(
          (sum, content) => sum + this.regions.estimatedBytes(content.source, fitScale({ width: current.width, height: current.height }, stage, 'contain')),
          0,
        )
      : 0;
    const neighbors = this.governor.prefetchNeighborsFor(slideBytes, this.bitmaps.budgetBytes);
    for (let step = 1; step <= neighbors; step++) {
      for (const neighbor of [index - step, index + step]) {
        const plan = slides[neighbor];
        if (!plan) {
          continue;
        }
        const scale = fitScale({ width: plan.width, height: plan.height }, stage, 'contain');
        for (const content of this.compose(plan, scale).contents) {
          void this.fetchPiece(doc, content, scale, 'prefetch', signal);
        }
      }
    }
  }

  private scheduleTiles(doc: DocumentStore, view: ViewState, composition: SlideComposition | null, scale: number, stage: Size): void {
    this.cancelSettle?.();
    this.cancelSettle = null;
    this.tileController?.abort(); // NFR-008: tiles made for another view are stale
    this.tileController = null;
    ++this.tileGeneration;
    this.tilesPending = false;
    if (view.zoom <= 1 || !composition || scale <= 0) {
      this.clearTiles();
      return;
    }
    // Zoom and pan keep the old tiles until the new ones are there; tiles of other content, or placed for another size, go at once.
    const shown = this.shownTiles;
    if (shown && (shown.doc !== doc || shown.composition !== composition || shown.scale !== scale)) {
      this.clearTiles();
    }
    this.cancelSettle = this.clock.schedule(TUNABLES.rendering.zoomSettleMs, () => {
      this.cancelSettle = null;
      this.renderTiles(doc, view, composition, scale, stage);
    });
  }

  private clearTiles(): void {
    this.tilesElement().nativeElement.replaceChildren();
    this.shownTiles = null;
  }

  /** SLD-018, NFR-007: only the visible part of the zoomed slide, in tiles of at most `tileSizePx`; they replace the stretched part together. */
  private renderTiles(doc: DocumentStore, view: ViewState, composition: SlideComposition, scale: number, stage: Size): void {
    const zoomed = { width: composition.width * scale * view.zoom, height: composition.height * scale * view.zoom };
    const visible = this.visibleZoomedRect(view, composition, scale, stage);
    if (!visible) {
      return;
    }
    const controller = new AbortController();
    this.tileController = controller;
    const generation = this.tileGeneration;
    const zoomedScale = scale * view.zoom;
    // The slide's own view key: a key of their own would drop the pieces of the slide that are still being rendered.
    const viewKey = this.viewKey;
    this.tilesPending = true;
    const layer = this.tilesElement().nativeElement;
    const dpr = Math.min(this.device.devicePixelRatio(), TUNABLES.resources.devicePixelRatioCap);
    const jobs = tilesCovering(visible, zoomed, TUNABLES.resources.tileSizePx).map(async (tile) => {
      const units: Rect = { x: tile.x / zoomedScale, y: tile.y / zoomedScale, width: tile.width / zoomedScale, height: tile.height / zoomedScale };
      const part = tileComposition(composition, units);
      const canvas = layer.ownerDocument.createElement('canvas');
      const pxPerUnit = fitScaleToPixelCap(part.width, part.height, zoomedScale * dpr, TUNABLES.resources.maxCanvasPixels);
      canvas.width = Math.max(1, Math.round(part.width * pxPerUnit));
      canvas.height = Math.max(1, Math.round(part.height * pxPerUnit));
      // CSS size in fitted-slide px: the wrapper's scale(zoom) makes it zoom-sharp.
      // Inline: elements made here do not get the component's encapsulated stylesheet.
      canvas.style.position = 'absolute';
      canvas.style.left = `${units.x * scale}px`;
      canvas.style.top = `${units.y * scale}px`;
      canvas.style.width = `${units.width * scale}px`;
      canvas.style.height = `${units.height * scale}px`;
      const context = canvas.getContext('2d');
      if (context) {
        drawBackground(context, part, pxPerUnit);
      }
      // NFR-022: each piece is drawn the moment it arrives; the cache may close its bitmap before the other pieces are there.
      const drawn = await Promise.all(
        part.contents.map(async (content) => {
          const bitmap = await this.fetchPiece(doc, content, zoomedScale, 'visible', controller.signal, viewKey);
          if (bitmap && context) {
            drawPiece(context, content, bitmap, pxPerUnit);
          }
          return bitmap !== null;
        }),
      );
      if (context) {
        drawOverlays(context, part, pxPerUnit);
      }
      return { rect: units, canvas, complete: !drawn.includes(false) };
    });
    void Promise.all(jobs).then((tiles) => {
      if (generation !== this.tileGeneration || controller.signal.aborted) {
        for (const { canvas } of tiles) {
          canvas.width = 0;
          canvas.height = 0;
        }
        return;
      }
      layer.replaceChildren(...tiles.map(({ canvas }) => canvas));
      this.tilesPending = false;
      this.shownTiles = { doc, composition, scale, zoomedScale, tiles };
    });
  }

  /**
   * One piece through the scheduler. A `visible` one that fails is asked for again, at most `tileRetryMax` times, as long
   * as it is wanted (NFR-008, NFR-022); null where it stays without a bitmap.
   */
  private async fetchPiece(
    doc: DocumentStore,
    content: SlideContent,
    scale: number,
    cls: 'visible' | 'prefetch',
    signal: AbortSignal,
    viewKey?: string,
  ): Promise<ImageBitmap | null> {
    const retries = cls === 'visible' ? TUNABLES.rendering.tileRetryMax : 0;
    for (let attempt = 0; ; attempt++) {
      const bitmap = await this.submitPiece(doc, content, scale, cls, signal, viewKey);
      const stale = signal.aborted || (viewKey !== undefined && !this.scheduler.isCurrentView(viewKey));
      if (bitmap !== null || stale || attempt >= retries) {
        return bitmap;
      }
    }
  }

  private async submitPiece(
    doc: DocumentStore,
    content: SlideContent,
    scale: number,
    cls: 'visible' | 'prefetch',
    signal: AbortSignal,
    viewKey: string | undefined,
  ): Promise<ImageBitmap | null> {
    const result = await this.scheduler.submit(
      cls,
      async (taskSignal) => {
        // The signal may have been aborted while the task waited; its listener would then never run (NFR-008).
        if (signal.aborted) {
          return null;
        }
        const merged = new AbortController();
        const abort = (): void => merged.abort();
        taskSignal.addEventListener('abort', abort);
        signal.addEventListener('abort', abort);
        try {
          const rendered = await this.regions.renderRegionCached(doc, { pageIndex: content.pageIndex, region: content.source, scale }, merged.signal);
          return rendered.ok ? rendered.value : null;
        } finally {
          taskSignal.removeEventListener('abort', abort);
          signal.removeEventListener('abort', abort);
        }
      },
      viewKey === undefined ? {} : { viewKey },
    );
    return result.ok ? result.value : null;
  }
}
