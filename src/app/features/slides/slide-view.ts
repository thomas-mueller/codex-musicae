import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { STAMP_SHAPES } from '../../../config/stamp-shapes';
import { TEXT_METRICS } from '../../../config/text-metrics';
import { TUNABLES } from '../../../config/tunables';
import { composeSlide, fitScale, fitScaleToPixelCap, pictureHeight, pictureWidth, placeStamps, placeStrokes, placeTexts, slidesAround } from '../../core';
import type { Size, SlideComposition, SlideContent, SlidePlan } from '../../core';
import { DEVICE_INFO } from '../../ports/device-info';
import type { DocumentStore } from '../../state/document.store';
import { BitmapCache } from '../../state/bitmap-cache';
import { RegionRenderer } from '../../state/region-renderer';
import { ResourceGovernor } from '../../state/resource-governor';
import { Scheduler } from '../../state/scheduler';
import { SlideTurnStore } from '../../state/slide-turn.store';
import type { SlideTurn } from '../../state/slide-turn.store';
import { TileProbe } from '../../state/tile-probe';
import type { TileLayerReport } from '../../state/tile-probe';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatTooltip } from '@angular/material/tooltip';
import { drawComposition, drawOverlays } from './draw-composition';
import { InkLayer } from './ink-layer';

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

/**
 * Full screen mode: the current slide as one canvas, fitted into the stage (SLD-010, SLD-011), with its ink above. The
 * pieces are fetched first and drawn at once, so the previous slide stays visible until the new one is complete. After a
 * step of the user the change is animated with a copy of the previous slide (NAV-035). The canvas is managed imperatively.
 */
@Component({
  selector: 'app-slide-view',
  imports: [MatIcon, MatProgressSpinner, MatTooltip, TranslocoPipe],
  template: `
    <div #slide class="slide" data-testid="slide" [hidden]="composition() === null">
      <canvas #canvas data-testid="slide-canvas"></canvas>
      <canvas #inkHighlighter class="ink highlighter" data-testid="ink-highlighter-canvas"></canvas>
      <canvas #ink class="ink" data-testid="ink-canvas"></canvas>
      <canvas #dimming class="ink" data-testid="dimming-canvas"></canvas>
    </div>
    <canvas #leaving class="leaving" data-testid="leaving-canvas" aria-hidden="true" hidden></canvas>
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
    .slide { position: relative; flex: none; }
    canvas { display: block; }
    canvas[hidden] { display: none; }
    .leaving { position: absolute; inset: 0; margin: auto; pointer-events: none; }
    .slide, .leaving { transform-origin: left center; } /* the hinge of the page turn */
    .ink { position: absolute; inset: 0; pointer-events: none; }
    .ink.highlighter { mix-blend-mode: multiply; }
    .empty { display: inline-flex; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SlideView {
  readonly document = input.required<DocumentStore>();

  protected readonly spinnerSize = TUNABLES.layout.iconSizePx;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly slideElement = viewChild.required<ElementRef<HTMLElement>>('slide');
  private readonly inkHighlighterCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('inkHighlighter');
  private readonly inkCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('ink');
  private readonly dimmingCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('dimming');
  private readonly leavingCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('leaving');
  private inkLayer: InkLayer | null = null;
  /** NAV-035: the running animation of a slide change. */
  private turning: { readonly animations: readonly Animation[]; readonly leaving: HTMLCanvasElement } | null = null;
  private readonly turns = inject(SlideTurnStore);
  /** What the canvases show right now: ink is always placed with this, never with a composition that is still loading. */
  private painted: { doc: DocumentStore; composition: SlideComposition } | null = null;
  private readonly scheduler = inject(Scheduler);
  private readonly regions = inject(RegionRenderer);
  private readonly bitmaps = inject(BitmapCache);
  private readonly governor = inject(ResourceGovernor);
  private readonly device = inject(DEVICE_INFO);
  private controller: AbortController | null = null;
  private generation = 0;
  /** TST-017: what is being rendered, for the probe only. */
  private basePending = false;
  private baseMissing = 0;
  /** The size of the area the slide is shown in. */
  private readonly stage = signal<Size>({ width: 0, height: 0 });

  private readonly plan = computed<SlidePlan | null>(() => {
    const doc = this.document();
    return doc.slides()[doc.currentSlideIndex()] ?? null;
  });
  private readonly pageSizes = computed(() => this.document().pageInfos().map((p) => ({ width: p.width, height: p.height })));
  /** SLD-007..SLD-009, SLD-029: widened to the stage where the stage is wider than the slide. */
  protected readonly composition = computed(
    () => {
      const plan = this.plan();
      return plan ? this.compose(this.document().currentSlideIndex(), this.displayScale()) : null;
    },
    // Detection results of other pages recompute it without changing it; a render would cancel the running detection task.
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  /** SLD-010, SLD-011: CSS px per slide unit; equal for all normal slides because their width is equal. */
  protected readonly displayScale = computed(() => {
    const plan = this.plan();
    const stage = this.stage();
    return plan && stage.width > 0 && stage.height > 0 ? fitScale({ width: plan.width, height: plan.height }, stage, 'contain') : 0;
  });

  /** Slide `index` with the neighboring slides above and below it (SLD-008). */
  private compose(index: number, scale: number): SlideComposition {
    const slides = this.document().slides();
    const plan = slides[index]!;
    const stage = this.stage();
    return composeSlide(plan, this.document().geoms(), this.pageSizes(), pictureWidth(plan, stage.width, scale), {
      around: slidesAround(slides, index),
      height: pictureHeight(plan, stage.height, scale),
    });
  }

  constructor() {
    effect(() => {
      const doc = this.document();
      const composition = this.composition();
      const scale = this.displayScale();
      const index = doc.currentSlideIndex();
      untracked(() => this.render(doc, composition, scale, index));
    });
    // ANN-012: the ink follows the strokes, texts and stamps of the document (add, erase, undo, redo); a text being written is hidden.
    effect(() => {
      this.document().strokes();
      this.document().texts();
      this.document().stamps();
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
    destroyRef.onDestroy(() => {
      this.controller?.abort();
      this.endTurn();
    });
  }

  /** TST-017: the slide as it is on screen; reads only. It is never zoomed, so it has no tiles. */
  private report(): TileLayerReport | null {
    const composition = this.composition();
    if (!composition || this.displayScale() <= 0) {
      return null;
    }
    const origin = this.slideElement().nativeElement.getBoundingClientRect();
    return {
      kind: 'slide',
      pageIndex: null,
      origin,
      viewport: this.host.getBoundingClientRect(),
      unitPx: origin.width / composition.width,
      tiled: false,
      pending: this.basePending,
      missing: this.baseMissing,
      tiles: [],
    };
  }

  private measure(): void {
    this.stage.set({ width: this.host.clientWidth, height: this.host.clientHeight });
  }

  private render(doc: DocumentStore, composition: ReturnType<SlideView['composition']>, scale: number, index: number): void {
    this.endTurn(); // a further change does not wait for the animation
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
    this.scheduler.setViewKey(viewKey);
    const pieces = composition.contents.map((content) => this.fetchPiece(doc, content, scale, 'visible', controller.signal, viewKey).then(holdPiece));
    void Promise.all(pieces).then((held) => {
      if (generation === this.generation && !controller.signal.aborted) {
        const bitmaps = held.map((piece) => piece.bitmap);
        this.basePending = false;
        this.baseMissing = bitmaps.filter((bitmap) => bitmap === null).length;
        this.paint(composition, bitmaps, scale, index);
        this.prefetch(doc, index, controller.signal);
      }
      held.forEach((piece) => piece.release());
    });
  }

  /** The backing store is resized only now: resizing clears a canvas, and the old slide must stay until this one is complete. */
  private paint(composition: NonNullable<ReturnType<SlideView['composition']>>, bitmaps: ReadonlyArray<ImageBitmap | null>, scale: number, index: number): void {
    const canvas = this.canvas().nativeElement;
    const turn = this.turns.take(this.document(), index);
    const leaving = turn && this.painted ? this.copyShownSlide() : null; // before the canvases are cleared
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
    this.ink().resize(canvas.width, canvas.height, width, height, pxPerUnit); // same geometry, so ink lines up with the page
    const context = canvas.getContext('2d');
    if (context) {
      drawComposition(context, composition, bitmaps, pxPerUnit);
    }
    this.paintDimming(composition, canvas, pxPerUnit);
    this.painted = { doc: this.document(), composition };
    this.redrawInk();
    if (turn && leaving) {
      this.animateTurn(turn, leaving);
    }
  }

  /** SLD-036: the dimming lies above the ink, on a canvas of its own with the geometry of the page. */
  private paintDimming(composition: SlideComposition, page: HTMLCanvasElement, pxPerUnit: number): void {
    const dimming = this.dimmingCanvas().nativeElement;
    dimming.width = page.width; // resizing wipes it
    dimming.height = page.height;
    dimming.style.width = page.style.width;
    dimming.style.height = page.style.height;
    const context = dimming.getContext('2d');
    if (context) {
      drawOverlays(context, composition, pxPerUnit);
    }
  }

  /** NAV-035: page and ink as they are on screen, in one picture; null where nothing could be animated. */
  private copyShownSlide(): HTMLCanvasElement | null {
    const page = this.canvas().nativeElement;
    const copy = this.leavingCanvas().nativeElement;
    if (typeof copy.animate !== 'function') {
      return null;
    }
    copy.width = page.width;
    copy.height = page.height;
    copy.style.width = page.style.width;
    copy.style.height = page.style.height;
    const context = copy.getContext('2d');
    if (!context) {
      return null;
    }
    context.drawImage(page, 0, 0);
    context.globalCompositeOperation = 'multiply'; // as the highlighter layer is blended on screen
    context.drawImage(this.inkHighlighterCanvas().nativeElement, 0, 0);
    context.globalCompositeOperation = 'source-over';
    context.drawImage(this.inkCanvas().nativeElement, 0, 0);
    context.drawImage(this.dimmingCanvas().nativeElement, 0, 0);
    return copy;
  }

  private animateTurn(turn: SlideTurn, leaving: HTMLCanvasElement): void {
    leaving.hidden = false;
    const animations = turn.style === 'push' ? this.pushAside(turn.direction, leaving) : [this.turnPage(turn.direction, leaving)];
    animations[0]!.onfinish = (): void => this.endTurn();
    this.turning = { animations, leaving };
  }

  /** NAV-035: the new slide pushes the previous one out, forward from the right and back from the left. */
  private pushAside(direction: 1 | -1, leaving: HTMLCanvasElement): Animation[] {
    const { durationMs: duration, easing } = TUNABLES.navigation.turnAnimation;
    const distance = this.stage().width * direction;
    const moveX = (from: number, to: number): Keyframe[] => [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }];
    return [
      leaving.animate(moveX(0, -distance), { duration, easing, fill: 'forwards' }),
      this.slideElement().nativeElement.animate(moveX(distance, 0), { duration, easing }),
    ];
  }

  /**
   * NAV-035: a page hinged at its left edge. Forward the previous slide swings away and uncovers the new one; back the
   * earlier slide swings in over the one left.
   */
  private turnPage(direction: 1 | -1, leaving: HTMLCanvasElement): Animation {
    const { durationMs: duration, easing, perspectiveWidths, shade } = TUNABLES.navigation.turnAnimation;
    const slide = this.slideElement().nativeElement;
    const perspective = `perspective(${parseFloat(slide.style.width) * perspectiveWidths}px)`;
    const flat: Keyframe = { transform: `${perspective} rotateY(0deg)`, filter: 'brightness(1)' };
    const turned: Keyframe = { transform: `${perspective} rotateY(-90deg)`, filter: `brightness(${shade})` };
    return direction > 0
      ? leaving.animate([flat, turned], { duration, easing, fill: 'forwards' }) // the copy lies above the new slide
      : slide.animate([{ ...turned, zIndex: 1 }, { ...flat, zIndex: 1 }], { duration, easing }); // the new slide lies above the copy
  }

  /** Ends the animation where it is and releases the copy of the previous slide. */
  private endTurn(): void {
    if (!this.turning) {
      return;
    }
    const { animations, leaving } = this.turning;
    this.turning = null;
    animations.forEach((animation) => animation.cancel());
    leaving.hidden = true;
    leaving.width = 0;
    leaving.height = 0;
  }

  private ink(): InkLayer {
    this.inkLayer ??= new InkLayer({ highlighter: this.inkHighlighterCanvas().nativeElement, pen: this.inkCanvas().nativeElement });
    return this.inkLayer;
  }

  /** Strokes, texts and stamps of the pages on the painted slide, in every placement (repeated systems show them again). */
  private redrawInk(): void {
    const doc = this.document();
    if (this.painted?.doc !== doc) {
      return;
    }
    const placed = placeStrokes(this.painted.composition, (page) => doc.strokesOfPage(page), (page) => doc.pageInfos()[page]?.box);
    const texts = placeTexts(this.painted.composition, (page) => doc.textsOfPage(page), (page) => doc.pageInfos()[page]?.box, TEXT_METRICS);
    const stamps = placeStamps(this.painted.composition, (page) => doc.stampsOfPage(page), (page) => doc.pageInfos()[page]?.box, STAMP_SHAPES);
    this.ink().setContent(placed, texts, stamps);
  }

  /** NFR-003, NFR-004: warm the cache for the neighbors; without a view key, because those would be dropped as stale. */
  private prefetch(doc: DocumentStore, index: number, signal: AbortSignal): void {
    const stage = this.stage();
    const slides = doc.slides();
    // NFR-027: only as many neighbors as fit into the cache budget together with the displayed slide, so a prefetch never evicts it.
    const current = slides[index];
    const slideBytes = current
      ? this.compose(index, fitScale({ width: current.width, height: current.height }, stage, 'contain')).contents.reduce(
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
        for (const content of this.compose(neighbor, scale).contents) {
          void this.fetchPiece(doc, content, scale, 'prefetch', signal);
        }
      }
    }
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
