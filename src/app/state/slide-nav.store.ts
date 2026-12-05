import { computed, inject, Injectable, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { clampPan, counterText, FIT_VIEW, fitScale, percentOfScale, pictureWidth, scaleOfPercent, widenLimits, zoomAround } from '../core';
import type { Point, Size } from '../core';
import { CrossFilePlayback } from './cross-file-playback.service';
import { SessionStore } from './session.store';
import { StrokeGate } from './stroke-gate';
import { UiStore } from './ui.store';

/**
 * Annotation-mode navigation of the active document: current slide, indicator text and the slider. NAV-020, SLD-016
 * A slider drag shows its value at once; the slide itself follows at most once per animation frame.
 */
@Injectable({ providedIn: 'root' })
export class SlideNavStore {
  private readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  private readonly gate = inject(StrokeGate);
  private readonly playback = inject(CrossFilePlayback);
  private readonly scrubSignal = signal<number | null>(null);
  private frame: number | null = null;

  readonly document = computed(() => {
    const doc = this.session.activeDocument();
    return doc?.status() === 'ready' ? doc : null;
  });
  /** Controls act only in annotation mode with a ready tab. */
  readonly active = computed(() => this.ui.mode() === 'annotation' && this.document() !== null);
  readonly count = computed(() => this.document()?.slideCount() ?? 0);
  /** The slide on display, or the one the slider is being dragged to. */
  readonly shown = computed(() => this.scrubSignal() ?? this.document()?.currentSlideIndex() ?? 0);
  /** FIL-052: at the first slide of an arrival there is a file to go back to. */
  readonly canPrevious = computed(() => this.active() && this.count() > 0 && (this.shown() > 0 || this.playback.canReturn()));
  /** FIL-051: at the last slide a cross-file jump may lead on. */
  readonly canNext = computed(() => this.active() && (this.shown() < this.count() - 1 || this.playback.canContinue()));
  readonly canSlide = computed(() => this.active() && this.count() > 0);
  /** Size of the area the slide is shown in; reported by `SlideView`. */
  readonly stage = signal<Size>({ width: 0, height: 0 });
  private readonly plan = computed(() => {
    const doc = this.document();
    return doc?.slides()[doc.currentSlideIndex()] ?? null;
  });
  /** SLD-010, SLD-011: CSS px per slide unit that fits the current slide into the stage. */
  readonly displayScale = computed(() => {
    const plan = this.plan();
    const stage = this.stage();
    return plan && stage.width > 0 && stage.height > 0 ? fitScale({ width: plan.width, height: plan.height }, stage, 'contain') : 0;
  });
  /** The slide at zoom 1, in CSS px, with the page content beside it (SLD-029). */
  readonly fitted = computed<Size>(() => {
    const plan = this.plan();
    const scale = this.displayScale();
    return plan ? { width: pictureWidth(plan, this.stage().width, scale) * scale, height: plan.height * scale } : { width: 0, height: 0 };
  });
  readonly view = computed(() => this.document()?.slideView() ?? FIT_VIEW);
  /** NAV-034: from fit to `zoom.max`, widened so that every percentage of the zoom choice can be reached. */
  private readonly zoomLimits = computed(() => {
    const scale = this.displayScale();
    const { cssPxPerPt, percentages } = TUNABLES.zoom;
    return scale > 0
      ? widenLimits(TUNABLES.zoom, scaleOfPercent(Math.min(...percentages), cssPxPerPt) / scale, scaleOfPercent(Math.max(...percentages), cssPxPerPt) / scale)
      : TUNABLES.zoom;
  });
  /** UIX-055: the slide as a percentage of the real size, rounded; 0 while there is no measured slide. */
  readonly zoomPercent = computed(() => percentOfScale(this.displayScale() * this.view().zoom, TUNABLES.zoom.cssPxPerPt));
  /** UIX-055: the zoom at which the slide is as wide as the stage; 0 while there is no measured slide. */
  private readonly fitWidthZoom = computed(() => {
    const plan = this.plan();
    const scale = this.displayScale();
    return plan && scale > 0 ? this.stage().width / (plan.width * scale) : 0;
  });
  /** UIX-055: the fit the slide is in. A slide as wide as the stage is in both; "page" is named then. */
  readonly fit = computed<'page' | 'width' | null>(() => {
    const { zoom } = this.view();
    const near = (target: number): boolean => Math.abs(zoom - target) <= TUNABLES.zoom.fitEpsilon;
    return near(FIT_VIEW.zoom) ? 'page' : near(this.fitWidthZoom()) ? 'width' : null;
  });
  readonly canZoom = computed(() => this.active() && this.displayScale() > 0);
  readonly canZoomIn = computed(() => this.canZoom() && this.view().zoom < this.zoomLimits().max);
  readonly canZoomOut = computed(() => this.active() && this.view().zoom > this.zoomLimits().min);
  readonly canZoomReset = computed(() => this.active() && (this.view().zoom !== FIT_VIEW.zoom || this.view().panX !== 0 || this.view().panY !== 0));
  /** SLD-016: "x / n", "x / n+" while the count may still grow, empty when there is nothing to show. */
  readonly indicatorText = computed(() => {
    const doc = this.document();
    if (!this.active() || !doc || this.count() === 0) {
      return '';
    }
    return counterText(this.shown() + 1, this.count(), !doc.slideCountIsFinal(), {
      separator: TUNABLES.layout.indicatorSeparator,
      openSuffix: TUNABLES.layout.indicatorOpenSuffix,
    });
  });

  zoomIn(): void {
    this.zoomBy(TUNABLES.zoom.buttonStep);
  }

  zoomOut(): void {
    this.zoomBy(1 / TUNABLES.zoom.buttonStep);
  }

  zoomReset(): void {
    this.document()?.slideView.set(FIT_VIEW);
  }

  zoomToPercent(percent: number): void {
    const current = this.displayScale() * this.view().zoom;
    if (current > 0) {
      this.zoomBy(scaleOfPercent(percent, TUNABLES.zoom.cssPxPerPt) / current);
    }
  }

  /** UIX-055: from fit, so that the slide lies centered. */
  zoomFitWidth(): void {
    const zoom = this.fitWidthZoom();
    if (zoom > 0) {
      this.zoomReset();
      this.zoomBy(zoom);
    }
  }

  /** SLD-018: the buttons zoom around the stage center. */
  private zoomBy(factor: number): void {
    const stage = this.stage();
    this.zoomAt(factor, { x: stage.width / 2, y: stage.height / 2 });
  }

  /**
   * NAV-013, NAV-034: zoom around `anchor` (stage px), within the zoom limits. NAV-023: `move` is how far
   * the anchor came since the last step of a pinch.
   */
  zoomAt(factor: number, anchor: Point, move?: Point): void {
    const doc = this.document();
    if (doc && this.active() && this.displayScale() > 0) {
      doc.slideView.set(zoomAround(doc.slideView(), factor, anchor, this.zoomLimits(), this.fitted(), this.stage(), move));
    }
  }

  /** NAV-012, NAV-034: moves the zoomed slide by (dx, dy) px, within the limits of NAV-024. */
  panBy(dx: number, dy: number): void {
    const doc = this.document();
    if (doc && this.active() && this.displayScale() > 0) {
      const view = doc.slideView();
      doc.slideView.set(clampPan({ ...view, panX: view.panX + dx, panY: view.panY + dy }, this.fitted()));
    }
  }

  /** ANN-013: buttons and slider wait for a stroke in progress, like the navigation commands. */
  previous(): void {
    this.gate.run(() => this.turn(-1));
  }

  next(): void {
    this.gate.run(() => this.turn(1));
  }

  private turn(direction: 1 | -1): void {
    const dragged = this.scrubSignal();
    if (dragged !== null) {
      this.goTo(dragged);
    }
    this.playback.step(direction);
  }

  goTo(index: number): void {
    this.cancelFrame();
    this.scrubSignal.set(null);
    this.document()?.goToSlide(index);
  }

  /** Slider `input` event: the display updates now, rendering follows with the next animation frame. */
  scrub(index: number): void {
    this.gate.run(() => this.scrubNow(index));
  }

  private scrubNow(index: number): void {
    if (!this.canSlide()) {
      return;
    }
    this.scrubSignal.set(Math.min(Math.max(0, index), this.count() - 1));
    if (this.frame === null) {
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        const target = this.scrubSignal();
        this.scrubSignal.set(null);
        if (target !== null) {
          this.document()?.goToSlide(target);
        }
      });
    }
  }

  private cancelFrame(): void {
    if (this.frame !== null) {
      cancelAnimationFrame(this.frame);
      this.frame = null;
    }
  }
}
