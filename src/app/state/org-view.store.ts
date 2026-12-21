import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { barsOfJunction, fitScale, layoutPages, orgZoomLimits, pageAtOffset, scrollAfterZoom, spansInView, percentOfScale, scaleOfPercent, widenLimits, isCrossFile, slideIndexOfEntry, usablePrefix } from '../core';
import type { Bar, DetectionParams, Point, Size, RerunScope } from '../core';
import { DetectionService } from './detection.service';
import type { DocumentStore } from './document.store';
import { SessionStore } from './session.store';
import { UiStore } from './ui.store';

/** A browser rounds scroll offsets: this close to a position counts as there. */
const SCROLL_SLACK_PX = 1;

/** A request for the viewer to scroll vertically to `top`; `seq` makes equal requests distinct. */
interface ScrollRequest {
  readonly top: number;
  /** Horizontal offset; unchanged when omitted. */
  readonly left?: number;
  readonly animate: boolean;
  readonly seq: number;
}

/** A place on the pages that the view is asked to go to. */
type Target = NonNullable<ReturnType<DocumentStore['orgRestore']>>;

/** ORG-057: the view as it was before the user moved it. */
interface View {
  readonly zoom: number;
  readonly top: number;
}

/** NAV-032: a screen step from `from` to `to`; it holds only in the same file at the same scale. */
interface Heading {
  readonly doc: DocumentStore;
  readonly scale: number;
  readonly from: number;
  readonly to: number;
}

/**
 * Organization-mode view of the active document: layout, scale, current page and zoom limits as `computed()`
 * over `core/view`, shared by the viewer and the bottom bar (ORG-001, ORG-004, ORG-005, ORG-058, ORG-050, ORG-056, ORG-057, NAV-032).
 * The methods are what the commands Next, Previous and Zoom call until the command bus exists (M13).
 */
@Injectable({ providedIn: 'root' })
export class OrgViewStore {
  private readonly session = inject(SessionStore);
  private readonly ui = inject(UiStore);
  private readonly detection = inject(DetectionService);
  private readonly requestSignal = signal<ScrollRequest | null>(null);
  private seq = 0;
  /** NAV-032: the screen step the viewer is still scrolling to, and what it was asked for. */
  private heading: Heading | null = null;
  /** ORG-056: where the pages went on leaving full screen mode, and in which file. */
  private revealed: { readonly doc: DocumentStore; readonly target: Target } | null = null;
  /** ORG-056: where full screen mode was entered from. */
  private left: { readonly doc: DocumentStore; readonly entry: number; readonly target: Target } | null = null;

  /** ORG-057: per tab shown since organization mode was entered, its view before the user moved it. */
  private baselines = new WeakMap<DocumentStore, View>();

  /** Size of the scroll container, reported by the viewer. */
  readonly viewport = signal<Size>({ width: 0, height: 0 });
  readonly scrollRequest = this.requestSignal.asReadonly();
  /** MRK-050: a junction to scroll to once the viewer shows that tab. */
  readonly reveal = signal<{ readonly tabId: string; readonly junction: number } | null>(null);

  readonly document = computed(() => {
    const doc = this.session.activeDocument();
    return doc?.status() === 'ready' ? doc : null;
  });
  /** DET-040: the scope of the detection that is running on the shown file, or null. A first detection is one of all pages. */
  readonly detecting = computed<RerunScope | null>(() => {
    const doc = this.document();
    if (doc === null || doc.detectionComplete()) {
      return null;
    }
    return (doc.candidate()?.target ?? null) === null ? 'all' : 'page';
  });
  /** ORG-064, ORG-069: the progress bar of the detection is shown: while all pages are detected and for a moment after it. */
  readonly detectionLine = computed(() => {
    const doc = this.document();
    if (doc === null) {
      return false;
    }
    const running = this.detecting();
    return running === 'all' || (running === null && this.detection.justFinished() === doc);
  });
  /** MRK-041: the shown file has marks of its own, or another open file has a jump that arrives in it. */
  readonly hasMarks = computed(() => {
    const doc = this.document();
    if (doc === null) {
      return false;
    }
    const { start, jumps, bookmarks, stops, breaks } = doc.systemMarks();
    if (start !== null || jumps.length + bookmarks.length + stops.length + breaks.length > 0) {
      return true;
    }
    const entries = this.session.sessionEntries();
    const name = entries.find((entry) => entry.document === doc)?.ref.name;
    return entries.some(
      (entry) => entry.document !== doc && entry.document.systemMarks().jumps.some((jump) => isCrossFile(jump.to) && jump.to.file === name),
    );
  });
  /** Controls act only in organization mode with a ready tab. */
  readonly active = computed(() => this.ui.mode() === 'organization' && this.document() !== null);

  readonly pageSizes = computed<Size[]>(() =>
    (this.document()?.pageInfos() ?? []).map((info) => ({ width: info.width, height: info.height })),
  );
  readonly pageCount = computed(() => this.pageSizes().length);
  readonly widest = computed<Size>(() =>
    this.pageSizes().reduce((best, size) => (size.width > best.width ? size : best), { width: 0, height: 0 }),
  );
  /** Zoom limits relative to fit-width (core contract). */
  private readonly limitsFromFitWidth = computed(() => orgZoomLimits(this.widest(), this.viewport(), TUNABLES.zoom.max));
  /** ORG-058: the zoom value 1 means fit-page (or fit-width, per `zoom.orgDefault`); this is that zoom relative to fit-width. */
  private readonly zoomBase = computed(() => (TUNABLES.zoom.orgDefault === 'fitPage' ? this.limitsFromFitWidth().min : 1));
  /** ORG-058: fit-width scale of the widest page times the zoom base times the zoom. */
  readonly scale = computed(() => {
    const doc = this.document();
    return doc ? this.scaleOf(doc) : 0;
  });
  readonly layout = computed(() => layoutPages(this.pageSizes(), this.scale(), TUNABLES.rendering.orgPageGapPx));
  /** Extent of all pages. */
  readonly pagesWidth = computed(() => this.widest().width * this.scale());
  readonly pagesHeight = computed(() => {
    const layout = this.layout();
    const last = layout[layout.length - 1];
    return last ? last.top + last.height : 0;
  });
  /** ORG-001: content smaller than the viewport is centered; these are the scrollable extent and the vertical shift. */
  readonly sizerWidth = computed(() => Math.max(this.pagesWidth(), this.viewport().width));
  /**
   * UIX-042: the width the sizer sets itself; null while the pages fit, where it is as wide as the view. A width equal to
   * the measured one, which is rounded to whole pixels, can be wider than the view and show a scroll bar.
   */
  readonly overflowWidth = computed(() => {
    const pages = this.pagesWidth();
    return pages > this.viewport().width * (1 + TUNABLES.zoom.fitEpsilon) ? pages : null;
  });
  readonly sizerHeight = computed(() => Math.max(this.pagesHeight(), this.viewport().height));
  readonly offsetY = computed(() => Math.max(0, (this.viewport().height - this.pagesHeight()) / 2));

  /** ORG-004: index of the page covering the viewport center; -1 without pages. */
  readonly currentPage = computed(() => {
    const scroll = this.document()?.orgScroll();
    if (!scroll) {
      return -1;
    }
    return pageAtOffset(this.layout(), scroll.y + this.viewport().height / 2, TUNABLES.rendering.orgPageGapPx);
  });
  /** DET-030: the parameters the popup shows: a change not yet run, else the set that produced the current page. */
  readonly shownParams = computed<DetectionParams>(() => {
    const doc = this.document();
    return doc === null ? TUNABLES.detection.defaultParams : (doc.paramsEdit()?.params ?? doc.detection.paramsOfPage(Math.max(0, this.currentPage())));
  });
  /**
   * ORG-058: limits of the zoom value (1 = default fit): from fit-page to `zoom.max` times the fit-width scale, widened so
   * that every percentage of the choice can be reached.
   */
  readonly zoomLimits = computed(() => {
    const fitWidth = this.widest().width > 0 && this.viewport().width > 0 ? fitScale(this.widest(), this.viewport(), 'width') : 0;
    const levels = TUNABLES.zoom.percentages;
    const limits = this.limitsFromFitWidth();
    const { min, max } =
      fitWidth > 0 ? widenLimits(limits, scaleOfPercent(Math.min(...levels), TUNABLES.zoom.cssPxPerPt) / fitWidth, scaleOfPercent(Math.max(...levels), TUNABLES.zoom.cssPxPerPt) / fitWidth) : limits;
    const base = this.zoomBase();
    return { min: min / base, max: max / base };
  });
  /** ORG-058: the display scale as a percentage of the page's real size, rounded; 0 while the viewer is unmeasured. */
  readonly zoomPercent = computed(() => percentOfScale(this.scale(), TUNABLES.zoom.cssPxPerPt));
  /**
   * ORG-050: where pages are so small that the one at the top of the screen ends above the middle, the current page
   * (ORG-004) lies further down, and next and previous count from the top page instead; null otherwise.
   */
  private readonly smallTopPage = computed(() => {
    const scroll = this.document()?.orgScroll();
    if (!scroll) {
      return null;
    }
    const gap = TUNABLES.rendering.orgPageGapPx;
    const index = pageAtOffset(this.layout(), scroll.y, gap);
    const page = this.layout()[index];
    if (!page || page.height + gap / 2 > this.viewport().height / 2) {
      return null;
    }
    const below = scroll.y > page.top + SCROLL_SLACK_PX;
    const atEnd = scroll.y >= this.sizerHeight() - this.viewport().height - SCROLL_SLACK_PX;
    // Previous from below a page's top shows that page from its top.
    return { next: atEnd ? this.pageCount() : index + 1, previous: below ? index : index - 1 };
  });
  private readonly nextPage = computed(() => this.smallTopPage()?.next ?? this.currentPage() + 1);
  private readonly previousPage = computed(() => this.smallTopPage()?.previous ?? this.currentPage() - 1);
  /** NAV-032: next and previous step through a page that is higher than the view one screen at a time. */
  private readonly screenSteps = computed(() => {
    const page = this.layout()[this.currentPage()];
    return page !== undefined && page.height > this.viewport().height + SCROLL_SLACK_PX;
  });
  private readonly maxScroll = computed(() => Math.max(0, this.sizerHeight() - this.viewport().height));
  private readonly scrollY = computed(() => this.document()?.orgScroll()?.y ?? 0);
  readonly canPrevious = computed(
    () => this.active() && this.currentPage() >= 0 && (this.screenSteps() ? this.scrollY() > SCROLL_SLACK_PX : this.previousPage() >= 0),
  );
  readonly canNext = computed(
    () => this.active() && this.currentPage() >= 0 && (this.screenSteps() ? this.scrollY() < this.maxScroll() - SCROLL_SLACK_PX : this.nextPage() < this.pageCount()),
  );
  readonly canZoomOut = computed(() => this.active() && (this.document()?.orgZoom() ?? 0) > this.zoomLimits().min);
  readonly canZoomIn = computed(() => this.active() && (this.document()?.orgZoom() ?? 0) < this.zoomLimits().max);

  constructor() {
    // ORG-056: coming from full screen mode, the view goes to the slide that was shown there and zooms to show it.
    let shownMode = this.ui.mode();
    effect(() => {
      const mode = this.ui.mode();
      const from = shownMode;
      shownMode = mode;
      if (from === 'presentation' && mode === 'organization') {
        untracked(() => this.revealCurrentSlide());
      }
    });
    // ORG-057: on entering full screen mode, the slides follow a view the user has moved.
    let workMode = this.ui.mode();
    effect(() => {
      const mode = this.ui.mode();
      const from = workMode;
      workMode = mode;
      untracked(() => {
        if (from === 'organization' && mode !== 'organization') {
          this.followView();
          this.remember();
        } else if (from !== 'organization' && mode === 'organization') {
          this.baselines = new WeakMap();
        }
      });
    });
    // DET-030: values changed in the popup and not run belong to the page they were made on; scrolling to another one drops
    // them. Only the scroll position is followed: a resized viewer (an on-screen keyboard over a number field) is no move.
    effect(() => {
      const doc = this.document();
      if (!doc?.orgScroll()) {
        return;
      }
      untracked(() => {
        const edit = doc.paramsEdit();
        const page = this.currentPage();
        if (edit && this.active() && this.scale() > 0 && doc.orgRestore() === null && page >= 0 && page !== edit.pageIndex) {
          doc.paramsEdit.set(null);
        }
      });
    });
    // NAV-032: an arrived step, or a view that was moved elsewhere, is no longer headed for.
    effect(() => {
      const y = this.scrollY();
      untracked(() => {
        if (this.heading && !this.onTheWay(this.heading, y)) {
          this.heading = null;
        }
      });
    });
    // FIL-014: the stored position is applied as soon as the viewer has measured itself and the layout exists.
    effect(() => {
      const doc = this.document();
      const restore = doc?.orgRestore();
      if (!doc || !restore || this.layout().length === 0 || this.scale() <= 0) {
        return;
      }
      untracked(() => {
        // ORG-048: a stored zoom may lie outside the limits of this window.
        const { slide, zoom } = restore;
        if (zoom !== undefined) {
          doc.orgZoom.set(zoom);
        }
        // ORG-056: as large as an area of the slide's size fits the view, or as large as before; never wider than the pages
        if (slide || zoom !== undefined) {
          const wanted = slide ? fitScale(slide, this.viewport(), 'contain') : this.scale();
          const fit = Math.min(wanted, fitScale(this.widest(), this.viewport(), 'width'));
          doc.orgZoom.set(fit / (this.scale() / doc.orgZoom()));
        }
        const { min, max } = this.zoomLimits();
        doc.orgZoom.set(Math.max(min, Math.min(max, doc.orgZoom())));
        const layout = this.layout();
        const scale = this.scale();
        const index = Math.min(Math.max(0, restore.page), layout.length - 1);
        const page = layout[index];
        if (!page) {
          return;
        }
        // ORG-056, FIL-014: the position is the top of the view, whose whole width shows the pages.
        const top = Math.max(0, page.top + restore.offset * scale);
        const left = slide || zoom !== undefined ? 0 : undefined;
        doc.orgRestore.set(null);
        doc.orgScroll.update((scroll) => ({ x: left ?? scroll.x, y: top }));
        this.requestSignal.set({ top, ...(left === undefined ? {} : { left }), animate: false, seq: this.seq++ });
      });
    });
    // ORG-056: the view can change its size after it went to its place (the window leaving full screen, the sidenav): as
    // long as the user has not moved it, it goes there again. The zoom and the scroll offset alone would not keep it.
    effect(() => {
      const viewport = this.viewport();
      untracked(() => {
        const doc = this.document();
        const shown = this.revealed;
        if (!doc || shown?.doc !== doc || viewport.width <= 0 || this.ui.mode() !== 'organization' || doc.orgRestore() !== null || this.moved(doc)) {
          return;
        }
        this.baselines.delete(doc);
        doc.orgRestore.set(shown.target);
      });
    });
    // ORG-057: the view is remembered once it is measured and where ORG-056 or a stored position (FIL-014) put it.
    effect(() => {
      const doc = this.document();
      if (this.ui.mode() !== 'organization' || !doc || doc.orgRestore() !== null || this.scale() <= 0) {
        return;
      }
      untracked(() => {
        if (!this.baselines.has(doc)) {
          this.baselines.set(doc, { zoom: doc.orgZoom(), top: doc.orgScroll().y });
        }
      });
    });
  }

  /**
   * ORG-056: back on the pages. With the slide shown that full screen mode was entered with, they go to exactly the place
   * that was left. After a slide turn the first system of the current slide goes to the top of the view, zoomed so that an
   * area of the slide's size fits (within the zoom limits, at most fit-width): nothing played before it is in view then, so
   * ORG-057 finds the same slide again. The further parts of a split slide may lie outside. Either happens once the viewer
   * is there (FIL-014).
   */
  private revealCurrentSlide(): void {
    const doc = this.document();
    const slide = doc?.slides()[doc.currentSlideIndex()];
    const region = slide?.regions[0];
    if (!doc || !slide || !region) {
      return;
    }
    // The viewer measures itself again: the window may have changed since organization mode was last shown.
    this.viewport.set({ width: 0, height: 0 });
    const left = this.left;
    const target =
      left?.doc === doc && slideIndexOfEntry(doc.slides(), left.entry) === doc.currentSlideIndex()
        ? left.target
        : { page: region.pageIndex, offset: region.area.y, slide: { width: slide.width, height: slide.height } };
    this.revealed = { doc, target };
    doc.orgRestore.set(target);
  }

  /** ORG-056: the place on the pages and the entry shown as full screen mode is entered. */
  private remember(): void {
    const doc = this.document();
    const anchor = doc ? this.anchorOf(doc) : null;
    this.left = doc && anchor ? { doc, entry: doc.position().entry, target: { ...anchor, zoom: doc.orgZoom() } } : null;
  }

  /** Whether the user has scrolled or zoomed since the view of `doc` was remembered; no while it is not remembered. */
  private moved(doc: DocumentStore): boolean {
    const before = this.baselines.get(doc);
    if (!before) {
      return false;
    }
    // A browser does not scroll past the end, so a position asked for beyond it counts as the end.
    const reached = (top: number): number => Math.max(0, Math.min(top, this.maxScroll()));
    return doc.orgZoom() !== before.zoom || Math.abs(reached(doc.orgScroll().y) - reached(before.top)) > SCROLL_SLACK_PX;
  }

  /**
   * ORG-057: the slides show the first played system now in view, wherever the view is: a view that shows only systems that are
   * not played, or lies past the pages that already have slides, takes the closest played system there is.
   */
  private followView(): void {
    const doc = this.document();
    if (!doc) {
      return;
    }
    const top = Math.max(0, Math.min(doc.orgScroll().y, this.maxScroll()));
    const layout = this.layout();
    const entries = doc.playingOrder().entries;
    // Slides reach only as far as the pages detected in a row.
    const reach = usablePrefix(doc.detection.states());
    const systems = doc.systems().filter((system) => layout[system.pageIndex] !== undefined && system.pageIndex < reach && entries.includes(system.index));
    if (systems.length === 0) {
      return;
    }
    const scale = this.scale();
    const spans = systems.map((system) => ({
      top: layout[system.pageIndex]!.top + this.offsetY() + system.box.y * scale,
      height: system.box.height * scale,
    }));
    const seen = spansInView(spans, { top, height: this.viewport().height }).map((i) => systems[i]!.index);
    // At the end of the document the first system of the slide on display cannot be scrolled to the top, so what is
    // played before it stays in view above: as long as that system is in view, the slide stays.
    const shown = doc.slides()[doc.currentSlideIndex()];
    const first = shown ? entries[shown.entryStart] : undefined;
    const at = systems.findIndex((system) => system.index === first);
    const own = spans[at];
    const bottom = top + this.viewport().height;
    const middleIn = ({ top: y, height }: { top: number; height: number }): boolean => y + height / 2 >= top && y + height / 2 <= bottom;
    // in view as ORG-057 counts it: its middle is, or, where no system has its middle in view, it overlaps the view
    const inView = own !== undefined && (middleIn(own) || (!spans.some(middleIn) && own.top < bottom && own.top + own.height > top));
    if (first !== undefined && inView && own.top > this.maxScroll()) {
      return;
    }
    doc.showFirstSlideWith(seen);
  }

  /** ORG-001: the horizontal position of page `index` in the scrollable extent; pages are centered. */
  pageLeft(index: number): number {
    return (this.sizerWidth() - (this.layout()[index]?.width ?? 0)) / 2;
  }

  /** ORG-058: the display scale of `doc` at the current viewport; 0 while the viewer is unmeasured. */
  scaleOf(doc: DocumentStore): number {
    const sizes = doc.pageInfos().map((info) => ({ width: info.width, height: info.height }));
    const widest = sizes.reduce((best, size) => (size.width > best.width ? size : best), { width: 0, height: 0 });
    const viewport = this.viewport();
    if (widest.width <= 0 || viewport.width <= 0) {
      return 0;
    }
    const base = TUNABLES.zoom.orgDefault === 'fitPage' ? orgZoomLimits(widest, viewport, TUNABLES.zoom.max).min : 1;
    return fitScale(widest, viewport, 'width') * base * doc.orgZoom();
  }

  /**
   * FIL-014: where `doc` is scrolled to, as the page at the top of the viewport and the display-space distance (page points)
   * below that page's top. Null while the viewer is unmeasured.
   */
  anchorOf(doc: DocumentStore): { readonly page: number; readonly offset: number } | null {
    const scale = this.scaleOf(doc);
    const sizes = doc.pageInfos().map((info) => ({ width: info.width, height: info.height }));
    const layout = layoutPages(sizes, scale, TUNABLES.rendering.orgPageGapPx);
    if (scale <= 0 || layout.length === 0) {
      return null;
    }
    const y = doc.orgScroll().y;
    const index = pageAtOffset(layout, y, TUNABLES.rendering.orgPageGapPx);
    const page = layout[Math.max(0, index)];
    return page ? { page: Math.max(0, index), offset: Math.max(0, (y - page.top) / scale) } : null;
  }

  /** FIL-014: the place of the first region of the slide shown, as a position on the pages; null without slides. */
  slideAnchor(doc: DocumentStore): { readonly page: number; readonly offset: number } | null {
    const region = doc.slides()[doc.currentSlideIndex()]?.regions[0];
    return region ? { page: region.pageIndex, offset: region.area.y } : null;
  }

  /** ORG-005: scroll to the top of page `index` (clamped). */
  goToPage(index: number, animate: boolean): void {
    const page = this.layout()[Math.max(0, Math.min(index, this.pageCount() - 1))];
    if (!this.active() || !page) {
      return;
    }
    this.requestSignal.set({ top: page.top, animate, seq: this.seq++ });
  }

  /**
   * ORG-019: animated scroll that centers the first bar of `junction` (the bottom bar of the earlier page for a
   * page-change junction). The viewer clamps the offset to the scrollable range.
   */
  scrollToJunction(bars: readonly Bar[], junction: number): void {
    const bar = barsOfJunction(bars, junction)[0];
    const page = bar === undefined ? undefined : this.layout()[bar.pageIndex];
    if (!this.active() || bar === undefined || page === undefined) {
      return;
    }
    const height = Math.max(bar.height * this.scale(), TUNABLES.colors.orgBar.minHeightPx);
    const top = page.top + this.offsetY() + bar.y * this.scale();
    this.requestSignal.set({ top: Math.max(0, top + height / 2 - this.viewport().height / 2), animate: true, seq: this.seq++ });
  }

  /** NAV-032: one screen height on where the page is higher than the view, else one page. */
  next(): void {
    if (this.canNext()) {
      this.step(1);
    }
  }

  previous(): void {
    if (this.canPrevious()) {
      this.step(-1);
    }
  }

  private step(direction: 1 | -1): void {
    const doc = this.document();
    if (!doc || !this.screenSteps()) {
      this.goToPage(direction === 1 ? this.nextPage() : this.previousPage(), true);
      return;
    }
    const from = this.scrollY();
    // A press while the view still moves counts from where it is heading, so that quick presses lose nothing.
    const base = this.heading && this.onTheWay(this.heading, from) ? this.heading.to : from;
    const to = Math.max(0, Math.min(base + direction * this.viewport().height, this.maxScroll()));
    this.heading = { doc, scale: this.scale(), from, to };
    this.requestSignal.set({ top: to, animate: true, seq: this.seq++ });
  }

  /** Whether the view at `y` has not arrived yet and is still between the start and the target of the step. */
  private onTheWay(heading: Heading, y: number): boolean {
    const { doc, scale, from, to } = heading;
    return (
      doc === this.document() &&
      scale === this.scale() &&
      Math.abs(y - to) > SCROLL_SLACK_PX &&
      y >= Math.min(from, to) - SCROLL_SLACK_PX &&
      y <= Math.max(from, to) + SCROLL_SLACK_PX
    );
  }

  /** NAV-028: the content follows the fingers by (dx, dy), within the scrollable range. */
  panBy(dx: number, dy: number): void {
    const doc = this.document();
    const viewport = this.viewport();
    if (!doc || !this.active() || viewport.width <= 0) {
      return;
    }
    const scroll = doc.orgScroll();
    const left = Math.max(0, Math.min(scroll.x - dx, this.sizerWidth() - viewport.width));
    const top = Math.max(0, Math.min(scroll.y - dy, this.sizerHeight() - viewport.height));
    doc.orgScroll.set({ x: left, y: top });
    this.requestSignal.set({ left, top, animate: false, seq: this.seq++ });
  }

  zoomIn(): void {
    this.zoomTo((this.document()?.orgZoom() ?? 1) * TUNABLES.zoom.buttonStep);
  }

  zoomOut(): void {
    this.zoomTo((this.document()?.orgZoom() ?? 1) / TUNABLES.zoom.buttonStep);
  }

  /** ORG-058 "fit page": back to the default fit. */
  zoomReset(): void {
    this.zoomTo(1);
  }

  /** ORG-058: the widest page fills the width. */
  zoomFitWidth(): void {
    this.zoomTo(1 / this.zoomBase());
  }

  /** ORG-058: `percent` of the page's real size. */
  zoomToPercent(percent: number): void {
    const scale = this.scale();
    if (scale > 0) {
      this.zoomTo(((this.document()?.orgZoom() ?? 1) * scaleOfPercent(percent, TUNABLES.zoom.cssPxPerPt)) / scale);
    }
  }

  /** NAV-013, NAV-034: zoom by `factor`, keeping the content under `anchor` (scroll viewport px) in place. */
  zoomAt(factor: number, anchor: Point): void {
    this.zoomTo((this.document()?.orgZoom() ?? 1) * factor, anchor);
  }

  /** NAV-016: fit-width <-> `doubleTapZoomFactor` x fit-width, around `anchor`. */
  toggleDoubleTapZoom(anchor: Point): void {
    const fitWidthZoom = 1 / this.zoomBase();
    const zoomedIn = (this.document()?.orgZoom() ?? 1) > fitWidthZoom * (1 + TUNABLES.zoom.fitEpsilon);
    this.zoomTo(zoomedIn ? fitWidthZoom : fitWidthZoom * TUNABLES.gestures.doubleTapZoomFactor, anchor);
  }

  /** ORG-058: clamp to the limits and keep the content under `anchor` (default: the viewport center) in place. */
  private zoomTo(target: number, anchor?: Point): void {
    const doc = this.document();
    const viewport = this.viewport();
    if (!doc || !this.active() || viewport.width <= 0) {
      return;
    }
    const { min, max } = this.zoomLimits();
    const next = Math.max(min, Math.min(max, target));
    const old = doc.orgZoom();
    if (next === old) {
      return;
    }
    const scroll = scrollAfterZoom(doc.orgScroll(), anchor ?? { x: viewport.width / 2, y: viewport.height / 2 }, old, next);
    doc.orgZoom.set(next);
    doc.orgScroll.set({ x: Math.max(0, scroll.x), y: Math.max(0, scroll.y) });
  }
}
