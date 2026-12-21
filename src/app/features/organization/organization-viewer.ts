import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { TranslocoPipe, translateSignal } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { findMark, otherFileTap, printIndex, sameMarkKey, toolEnds, toolTap, pickInView, slideShape, EMPTY_SYSTEM_MARKS, previewPageView, workingPageView } from '../../core';
import type { Bar, EndZone, MarkKey, MarkMarker, MarkTool, PageView, Point, Rect, SystemInfo } from '../../core';
import { TextEditStore } from '../../state/text-edit.store';
import { StrokeCursor } from '../slides/stroke-cursor';
import { StrokePreview } from '../slides/stroke-preview';
import { DEVICE_INFO } from '../../ports/device-info';
import { CLOCK } from '../../state/clock';
import type { DocumentStore } from '../../state/document.store';
import { DetectionService } from '../../state/detection.service';
import { RefineService } from '../../state/refine.service';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { ResourceGovernor } from '../../state/resource-governor';
import { Scheduler } from '../../state/scheduler';
import { MatIcon } from '@angular/material/icon';
import { BarsLayer } from './bars-layer';
import { barLines } from './bar-rows';
import { documentMarkers } from './document-markers';
import { MarkText, POPUP_MARK_TEXT } from './mark-text';
import { SessionStore } from '../../state/session.store';
import { chipPlacement } from './chip-placement';
import { DeleteLayer } from './delete-layer';
import { RefineLayer } from './refine-layer';
import { MarkLayer } from './mark-layer';
import { MARK_TOOL_ENTRIES } from './mark-tools';
import { MarkMarkers } from './mark-markers';
import { PassStepper, POPUP_PASS_STEPPER } from './pass-stepper';
import { MatCard } from '@angular/material/card';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatToolbar } from '@angular/material/toolbar';
import { SelectionChip } from './selection-chip';
import { POPUP_DETECTION_PARAMS } from './detection-popups';
import { ParamsPreviewLayer } from './params-preview';
import { SystemFill } from './system-fill';
import { SlideHighlight } from './slide-highlight';
import { AspectRatioService } from '../../state/aspect-ratio.service';
import { SystemLabels } from './system-labels';
import { PageAnnotations } from './page-annotations';
import { PageDraw } from './page-draw';
import { PageTiles } from './page-tiles';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';

interface TileJob {
  readonly index: number;
  readonly visible: Rect;
  readonly viewport: Rect;
  /** True for pages in the viewport, false for margin pages (DET-021 only looks at the former). */
  readonly inView: boolean;
}

const KEY_SEPARATOR = '|';
const NO_BARS: readonly never[] = [];

function groupByPage<T extends { readonly pageIndex: number }>(items: readonly T[]): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const item of items) {
    groups.set(item.pageIndex, [...(groups.get(item.pageIndex) ?? []), item]);
  }
  return groups;
}

/**
 * Organization mode: the whole PDF as a continuous vertical-scroll viewer on canvas grey (ORG-001).
 * Native scrolling; zoom and scroll position live in the DocumentStore per tab (ORG-006). Page boxes only here;
 * tiles are added by the rendering step.
 */
@Component({
  selector: 'app-organization-viewer',
  imports: [BarsLayer, DeleteLayer, LabelDirective, MarkLayer, MarkMarkers, MarkText, MatCard, MatIcon, MatIconButton, MatProgressSpinner, MatToolbar, PageAnnotations, PageDraw, PageTiles, ParamsPreviewLayer, PassStepper, RefineLayer, SelectionChip, SlideHighlight, StrokeCursor, StrokePreview, SystemFill, SystemLabels, TranslocoPipe],
  template: `
    @if (ui.pendingJump(); as pending) {
      <!-- MRK-022: the icon and its name ask for the end that is still missing -->
      @let missing = 'from' in pending ? 'target' : 'start';
      <mat-toolbar class="hint cm-hint" role="status" data-testid="org-hint-bar" [attr.data-missing]="missing" [attr.aria-label]="(missing === 'target' ? 'a11y.chooseTarget' : 'a11y.chooseStart') | transloco">
        <mat-icon class="prompt" [svgIcon]="missing === 'target' ? 'jumpEnd' : 'jump'" />
        @if (chosenFile(); as name) {
          <span class="file" data-testid="org-hint-file">{{ name }}</span>
        }
        <button matIconButton data-testid="org-hint-cancel" appLabel="cancel" (click)="ui.cancelPicking()"><mat-icon svgIcon="cancel" /></button>
      </mat-toolbar>
    }
    <div #scroller class="scroller" [class.drawing]="drawing()" data-testid="org-viewer" [attr.data-slides]="document().detectionComplete() ? document().slideCount() : null" (scroll)="onScroll()" (click)="onBackgroundClick($event)">
      <div class="sizer" data-testid="org-sizer" [style.width.px]="overflowWidth()" [style.height.px]="sizerHeight()">
        @for (page of layout(); track $index) {
          <div
            class="page"
            [attr.data-testid]="'org-page-' + $index"
            [style.top.px]="page.top + offsetY()"
            [style.left.px]="pageLeft($index)"
            [style.width.px]="page.width"
            [style.height.px]="page.height"
          ></div>
        }
        @for (job of jobs(); track document().tabId + ':' + job.index) {
          <div class="tiles" [style.top.px]="(layout()[job.index]?.top ?? 0) + offsetY()" [style.left.px]="pageLeft(job.index)" [style.width.px]="layout()[job.index]?.width" [style.height.px]="layout()[job.index]?.height">
            <app-page-tiles
              [document]="document()"
              [pageIndex]="job.index"
              [pageSize]="pageSizes()[job.index]!"
              [settledScale]="settledScale()"
              [liveScale]="scale()"
              [visibleRect]="job.visible"
              [viewportRect]="job.viewport"
            />
          </div>
          <!-- ANN-062: the annotations: the highlighter multiplied onto the print, above it the rest. -->
          @for (kind of annotationKinds; track kind) {
            <div class="annotations" [class.highlighter]="kind === 'highlighter'" [style.top.px]="(layout()[job.index]?.top ?? 0) + offsetY()" [style.left.px]="pageLeft(job.index)" [style.width.px]="layout()[job.index]?.width" [style.height.px]="layout()[job.index]?.height">
              <app-page-annotations
                [kind]="kind"
                [document]="document()"
                [pageIndex]="job.index"
                [pageSize]="pageSizes()[job.index]!"
                [settledScale]="settledScale()"
                [liveScale]="scale()"
                [visibleRect]="job.visible"
                [hidden]="hiddenInk()"
              />
            </div>
          }
        }
        @for (page of layout(); track $index) {
          <!-- A layer of its own below the overlay: blending only reaches the page where no other stacking context is between. -->
          <div class="blend" [style.top.px]="page.top + offsetY()" [style.left.px]="pageLeft($index)" [style.width.px]="page.width" [style.height.px]="page.height">
            @let view = shownView();
            @if (view.highlight === 'slides') {
              <app-slide-highlight [areas]="document().slideAreas()[$index] ?? []" [systems]="systemsOf($index)" [scale]="scale()" [numbered]="view.numbers === 'slide'" [filled]="!marking()" />
            } @else if (view.highlight === 'systems' && !marking()) {
              <app-system-fill [systems]="systemsOf($index)" [scale]="scale()" />
            }
            @if (view.numbers === 'system') {
              <app-system-labels [systems]="systemsOf($index)" [numbers]="document().numbers()" [scale]="scale()" [highlighted]="view.highlight === 'systems' && !marking()" />
            }
          </div>
          <div class="overlay" [style.top.px]="page.top + offsetY()" [style.left.px]="pageLeft($index)" [style.width.px]="page.width" [style.height.px]="page.height">
            <app-bars-layer [bars]="barsOf($index)" [scale]="scale()" [lines]="lines()" />
            <app-mark-markers [attr.inert]="inert()" [markers]="markersOf($index)" [scale]="scale()" [size]="page" [selected]="selectedMark()" (markerTap)="selectMark($event)" (placed)="onChipsPlaced($index, $event)" (markerLongPress)="onMarkerLongPress($event)" />
            @if (document().refinable($index)) {
              @if (ui.orgTool() === 'refine') {
                <app-refine-layer [document]="document()" [pageIndex]="$index" [size]="pageSizes()[$index]!" [scale]="scale()" />
              } @else if (ui.orgTool() === 'delete') {
                <app-delete-layer [systems]="systemsOf($index)" [scale]="scale()" (remove)="document().deleteSystem({ pageIndex: $index, system: $event })" />
              } @else if (zoneEnds().length > 0) {
                <app-mark-layer [systems]="systemsOf($index)" [scale]="scale()" [ends]="zoneEnds()" [pageIndex]="$index" [pending]="ui.pendingJump()" [pageSystemCounts]="document().pageSystemCounts()" [otherFile]="chosenFile() !== null" (zoneTap)="onZoneTap($index, $event)" />
              }
            }
            @if (paramsOpen() && $index === previewPage()) {
              <app-params-preview [size]="page" [params]="shownParams()" />
            }
            @if (isProcessing($index)) {
              <mat-spinner class="badge cm-spinner" [diameter]="spinnerSize" [attr.data-testid]="'org-processing-' + $index" [attr.aria-label]="'a11y.processing' | transloco" />
            }
          </div>
        }
        @if (ratioOutline(); as outline) {
          <!-- clipped to the pages' extent, so that a shape reaching beyond it scrolls nothing -->
          <div class="ratio-clip">
            <div class="ratio-highlight" data-testid="ratio-highlight" [style.left.px]="outline.x" [style.top.px]="outline.y" [style.width.px]="outline.width" [style.height.px]="outline.height"></div>
          </div>
        }
        @let chip = chipState();
        @if (chip) {
          <app-selection-chip
            class="chip"
            [style.left.px]="chip.position.x"
            [style.top.px]="chip.position.y"
            [jump]="chip.mark.kind === 'jump'"
            (clear)="onClear(chip.mark)"
            (openPass)="ui.openPopup(passStepperId)"
            (openText)="ui.openPopup(textPopupId)"
            (changeTarget)="onChangeTarget()"
          />
        }
        @let confirmAt = confirmPosition();
        @if (confirmAt) {
          <mat-card data-draft class="chip confirm" [style.left.px]="confirmAt.x" [style.top.px]="confirmAt.y">
            <button matIconButton data-testid="refine-confirm" appLabel="confirm" (click)="confirmDraft()">
              <mat-icon svgIcon="confirm" />
            </button>
          </mat-card>
        }
        @let stepper = stepperState();
        @if (stepper) {
          <app-pass-stepper
            class="chip"
            [style.left.px]="stepper.position.x"
            [style.top.px]="stepper.position.y"
            [pass]="stepper.pass"
            (passChange)="stepper.doc.updateJump(stepper.id, { pass: $event })"
          />
        }
        @let field = textState();
        @if (field) {
          <app-mark-text
            class="chip"
            [style.left.px]="field.position.x"
            [style.top.px]="field.position.y"
            [text]="field.text"
            (textChange)="document().setMarkText(field.mark, $event)"
            (closed)="ui.closePopup()"
          />
        }
        @if (drawing()) {
          <app-page-draw [document]="document()" [scroller]="scroller" [pages]="pageRects()" [pageSizes]="pageSizes()" [scale]="scale()" (hidden)="taken.set($event)" />
        }
      </div>
    </div>
    <app-stroke-preview />
    <app-stroke-cursor />
  `,
  styles: `
    :host { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; overflow: hidden; background: var(--cm-canvas-grey); }
    /*
     * MRK-029: the hint floats over the scroller: a row of its own would shrink the viewport, and with it the fit-page scale.
     * Centered, so that it leaves the ends of the systems free.
     */
    .hint { position: absolute; z-index: 4; top: var(--cm-marker-gap); left: 50%; transform: translateX(-50%); display: flex; align-items: center; max-width: 60%; width: auto; padding: 0; border-radius: var(--cm-chip-radius); box-shadow: 0 1px 4px rgb(0 0 0 / 0.3); }
    .hint button { flex: none; }
    .prompt { flex: none; margin: 0 var(--cm-marker-gap) 0 var(--cm-file-entry-gap); transform: rotate(var(--cm-marker-rotation)); }
    .file { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* UIX-042: no scroll bars */
    .scroller { width: 100%; flex: 1 1 0; min-height: 0; overflow: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch;
      /* ANN-062: a mouse drag selects nothing; a selection under the next drag would be dragged and cancel the stroke */
      user-select: none; -webkit-user-select: none; }
    /* ANN-062: one finger draws; the browser reads touch-action only up to the scroll container, so it stands here */
    .scroller.drawing { touch-action: none; }
    .sizer { position: relative; min-width: 100%; }
    .page { position: absolute; background: var(--cm-paper); }
    .tiles { position: absolute; }
    /* ANN-062: above the tile canvases (z-index 0 and 1) and, coming first in the document, below tints, bars and markers. */
    .annotations { position: absolute; z-index: 2; pointer-events: none; }
    .annotations.highlighter { mix-blend-mode: multiply; }
    /* Above the tile canvases: bars, jump markers, the size preview and the processing icon of a page (ORG-008, ORG-018, ORG-049, DET-016). */
    /* z-index: the tile canvases use 0 and 1, so both layers need 2 to paint above them; the overlay comes second and is on top. */
    /* ORG-026..ORG-029: system fill, bar tint and numbers are multiplied onto the page: the print stays visible. */
    .blend { position: absolute; z-index: 2; pointer-events: none; mix-blend-mode: multiply; }
    .overlay { position: absolute; z-index: 2; pointer-events: none; }
    .chip { position: absolute; z-index: 3; }
    .ratio-clip { position: absolute; z-index: 3; inset: 0; overflow: hidden; pointer-events: none; }
    .ratio-highlight { position: absolute; box-sizing: border-box; border: var(--cm-ratio-highlight-line) solid var(--cm-accent); }
    .confirm { padding: var(--cm-chip-padding); }
    .badge { position: absolute; top: var(--cm-page-badge-inset); right: var(--cm-page-badge-inset); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationViewer {
  readonly document = input.required<DocumentStore>();
  protected readonly spinnerSize = TUNABLES.layout.iconSizePx;
  /** In the order they lie on the page. */
  protected readonly annotationKinds = ['highlighter', 'pen'] as const;

  private readonly scrollerRef = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly textEdit = inject(TextEditStore);
  /** What the eraser or a drag has taken. */
  protected readonly taken = signal<ReadonlySet<string>>(new Set());
  /** ANN-041: and the text that is being changed, which its input shows. */
  protected readonly hiddenInk = computed<ReadonlySet<string>>(() => {
    const edited = this.textEdit.session()?.draft.before?.id;
    return edited === undefined ? this.taken() : new Set([...this.taken(), edited]);
  });
  /** The width of the view as last measured; while a text is written a lower view is an on-screen keyboard. */
  private viewWidth = 0;
  private readonly destroyRef = inject(DestroyRef);
  private readonly clock = inject(CLOCK);
  private readonly scheduler = inject(Scheduler);
  private readonly governor = inject(ResourceGovernor);
  private cancelSettle: (() => void) | null = null;
  private settledTab = '';
  private readonly view = inject(OrgViewStore);
  private readonly device = inject(DEVICE_INFO);
  private handledRequest = this.view.scrollRequest()?.seq ?? -1;
  private tween = 0;
  private frame = 0;

  /** ORG-049: while the parameters are open, the current page (whose values they show) carries the size preview. */
  protected readonly paramsOpen = computed(() => this.ui.popup()?.id === POPUP_DETECTION_PARAMS);
  protected readonly previewPage = computed(() => Math.max(0, this.view.currentPage()));
  protected readonly shownParams = this.view.shownParams;

  protected readonly pageSizes = this.view.pageSizes;
  protected readonly layout = this.view.layout;
  protected readonly overflowWidth = this.view.overflowWidth;
  protected readonly sizerHeight = this.view.sizerHeight;
  protected readonly offsetY = this.view.offsetY;
  protected readonly pageRects = computed(() =>
    this.layout().map((page, index) => ({ x: this.pageLeft(index), y: page.top + this.offsetY(), width: page.width, height: page.height })),
  );
  /** ORG-003: scale = fit-width scale of the widest page times the zoom. */
  readonly scale = this.view.scale;
  private readonly aspect = inject(AspectRatioService);
  /** SLD-033: the shape of a whole slide with the new ratio, at the topmost slide in view, shortly after a change. */
  /** ORG-067: with a drawing tool the pages are shown as printed, with their annotations. */
  protected readonly drawing = computed(() => this.ui.tool() !== null);
  /** ORG-063: the boxes of the file, or for a while the preview of a new slide format. */
  protected readonly shownView = computed<PageView>(() => {
    if (this.drawing()) {
      return { highlight: 'none', numbers: 'none', marks: false };
    }
    const view = this.document().pageView();
    // ORG-069: an unchanged view shows the system numbers while a tool of the strip is picked or a detection runs
    return this.aspect.previewingSlides() ? previewPageView(view) : workingPageView(view, this.ui.orgTool() !== null || this.view.detecting() !== null);
  });
  protected readonly ratioOutline = computed(() => {
    if (!this.aspect.highlighted()) {
      return null;
    }
    const layout = this.layout();
    const scale = this.scale();
    const rects = this.document().slides().flatMap((plan) => {
      const shape = slideShape(plan);
      const page = shape && layout[shape.pageIndex];
      if (!shape || !page) {
        return [];
      }
      const { x, y, width, height } = shape.rect;
      return [{ x: this.view.pageLeft(shape.pageIndex) + x * scale, y: page.top + this.offsetY() + y * scale, width: width * scale, height: height * scale }];
    });
    const scroll = this.document().orgScroll();
    return pickInView(rects, { ...this.view.viewport(), x: scroll.x, y: scroll.y });
  });
  /** Scale the tiles are rendered at; follows `scale` zoomSettleMs after its last change (ORG-002, NFR-008). */
  protected readonly settledScale = signal(0);

  /** Pages in the viewport plus the margin pages, each with the part to cover with tiles (ORG-002). */
  protected readonly jobs = computed<TileJob[]>(() => {
    const layout = this.layout();
    const viewport = this.view.viewport();
    const scroll = this.document().orgScroll();
    const margin = this.governor.prefetchNeighbors() > 0 ? TUNABLES.resources.orgRenderPagesAround : 0;
    if (this.settledScale() <= 0 || layout.length === 0) {
      return [];
    }
    const local = (index: number): Rect => ({
      x: scroll.x - this.pageLeft(index),
      y: scroll.y - (layout[index]?.top ?? 0) - this.offsetY(),
      width: viewport.width,
      height: viewport.height,
    });
    const clip = (r: Rect, w: number, h: number): Rect | null => {
      const x = Math.max(0, r.x);
      const y = Math.max(0, r.y);
      const width = Math.min(w, r.x + r.width) - x;
      const height = Math.min(h, r.y + r.height) - y;
      return width > 0 && height > 0 ? { x, y, width, height } : null;
    };
    const core: TileJob[] = [];
    layout.forEach((page, index) => {
      const view = local(index);
      const visible = clip(view, page.width, page.height);
      if (visible) {
        core.push({ index, visible, viewport: view, inView: true });
      }
    });
    const first = core[0]?.index;
    const last = core[core.length - 1]?.index;
    if (first === undefined || last === undefined) {
      return [];
    }
    const jobs = [...core];
    for (let offset = 1; offset <= margin; offset++) {
      for (const index of [first - offset, last + offset]) {
        const page = layout[index];
        if (!page) {
          continue;
        }
        const view = local(index);
        // Margin pages: full height, but only the viewport's horizontal range.
        const visible = clip({ ...view, y: 0, height: page.height }, page.width, page.height);
        if (visible) {
          jobs.push({ index, visible, viewport: view, inView: false });
        }
      }
    }
    return jobs.sort((a, b) => a.index - b.index);
  });

  protected readonly ui = inject(UiStore);
  protected readonly passStepperId = POPUP_PASS_STEPPER;
  private readonly detection = inject(DetectionService);
  private readonly session = inject(SessionStore);
  private readonly pagePrefix = translateSignal('mark.page');
  private readonly refine = inject(RefineService);
  /** While the refine or delete tool is active or a jump is half-defined, the markers take no taps; with a mark tool they do (MRK-044). */
  protected readonly inert = computed(() => (this.ui.orgTool() === 'refine' || this.ui.orgTool() === 'delete' || this.ui.pendingJump() !== null ? '' : null));
  private readonly markTool = computed<MarkTool | null>(() => MARK_TOOL_ENTRIES.find((e) => e.tool === this.ui.orgTool())?.tool ?? null);
  /** ORG-066: while marks are placed the highlight steps back, so that the areas to tap stand out. */
  protected readonly marking = computed(() => this.markTool() !== null || this.ui.pendingJump() !== null);
  /** MRK-038: the name of the file with the chosen end, while another one is shown. */
  protected readonly chosenFile = computed(() => {
    const tabId = this.ui.pendingJump() === null ? null : this.ui.pendingTab();
    return tabId === null || tabId === this.document().tabId ? null : (this.nameOf(tabId) ?? null);
  });
  /** MRK-020, MRK-021: the ends of the systems that take a tap now. MRK-037: a reference names its file only, so a name that two open files share can be neither end of such a jump. */
  protected readonly zoneEnds = computed(() => {
    const other = this.chosenFile();
    const shared = (name: string): boolean => this.session.sessionEntries().filter((entry) => entry.ref.name === name).length > 1;
    const shown = this.nameOf(this.document().tabId);
    return other !== null && (shared(other) || shown === undefined || shared(shown))
      ? []
      : toolEnds(this.markTool(), this.ui.pendingJump());
  });
  /** The pass stepper of a jump that is stored in another file, at the system tapped here. */
  private readonly otherStepper = signal<{ doc: DocumentStore; shownTab: string; id: number; pageIndex: number; system: number } | null>(null);
  /** ORG-034: the confirm icon next to the draft. */
  protected readonly confirmPosition = computed(() => {
    const draft = this.ui.refineDraft();
    if (draft === null || draft.saving || !this.document().refinable(draft.pageIndex)) {
      return null;
    }
    const size = TUNABLES.layout.minTouchTargetPx;
    return this.placeNearAnchor({ pageIndex: draft.pageIndex, ...draft.rect }, { width: size, height: size });
  });
  /** ORG-065: the user's marks show unless their box is off; a mark tool and a selected mark show them anyway. */
  private readonly marksShown = computed(() => !this.drawing() && (this.document().pageView().marks || this.markTool() !== null || this.selectedMark() !== null));
  protected readonly lines = computed(() => {
    const doc = this.document();
    const marks = this.marksShown() ? doc.systemMarks() : EMPTY_SYSTEM_MARKS;
    return barLines(marks, doc.systems(), doc.pageSystemCounts(), this.drawing() ? new Set<number>() : doc.addedBreaks());
  });
  private readonly markers = computed(() => (this.marksShown() ? documentMarkers(this.document(), this.session, this.pagePrefix()) : []));
  private readonly markersByPage = computed(() => groupByPage<MarkMarker>(this.markers()));
  /** MRK-044: the selected mark while it exists. */
  protected readonly selectedMark = computed(() => {
    const selection = this.ui.selection();
    return selection !== null && findMark(this.document().systemMarks(), selection) !== null ? selection : null;
  });
  private readonly selectedJump = computed(() => {
    const selection = this.selectedMark();
    return selection?.kind === 'jump' ? (this.document().systemMarks().jumps.find((j) => j.id === selection.id) ?? null) : null;
  });
  private readonly stepperOpen = computed(() => this.ui.popup()?.id === POPUP_PASS_STEPPER && this.selectedJump() !== null);
  private readonly textOpen = computed(() => this.ui.popup()?.id === POPUP_MARK_TEXT && this.selectedMark() !== null);
  protected readonly textPopupId = POPUP_MARK_TEXT;

  /** MRK-056: where the chips of each page are, and the chip that was tapped last. */
  private readonly chipPlaces = signal<ReadonlyMap<number, ReadonlyMap<string, Rect>>>(new Map());
  private readonly tappedChip = signal<string | null>(null);

  protected onChipsPlaced(pageIndex: number, places: ReadonlyMap<string, Rect>): void {
    const old = this.chipPlaces().get(pageIndex);
    const same =
      old?.size === places.size &&
      [...places].every(([key, rect]) => {
        const before = old.get(key);
        return before?.x === rect.x && before.y === rect.y && before.width === rect.width && before.height === rect.height;
      });
    if (!same) {
      this.chipPlaces.update((all) => new Map(all).set(pageIndex, places));
    }
  }

  /** Top-left of a floating control of `size` next to a vertical extent of a page (page points; content coordinates out). */
  private placeNearAnchor(anchor: { pageIndex: number; y: number; height: number }, size: { width: number; height: number }): Point | null {
    const page = this.layout()[anchor.pageIndex];
    if (page === undefined) {
      return null;
    }
    const scroll = this.document().orgScroll();
    const rect: Rect = {
      x: this.pageLeft(anchor.pageIndex),
      y: page.top + this.offsetY() + anchor.y * this.scale(),
      width: page.width,
      height: Math.max(anchor.height * this.scale(), TUNABLES.colors.orgBar.minHeightPx),
    };
    return chipPlacement(rect, size, { x: scroll.x, y: scroll.y, ...this.view.viewport() }, TUNABLES.layout.chipGapPx);
  }

  /** MRK-056: next to the chip of the mark: the one tapped, for a jump else that of its start, else of its other end. */
  private placeNearMark(mark: MarkKey, size: { width: number; height: number }): Point | null {
    const own = this.markers().filter((m) => m.mark !== null && sameMarkKey(m.mark, mark));
    const marker = own.find((m) => m.key === this.tappedChip()) ?? own.find((m) => m.role === 'origin') ?? own[0];
    const page = marker && this.layout()[marker.pageIndex];
    const chip = marker && this.chipPlaces().get(marker.pageIndex)?.get(marker.key);
    if (marker === undefined || page === undefined || chip === undefined) {
      return null;
    }
    const scroll = this.document().orgScroll();
    const anchor = { ...chip, x: this.pageLeft(marker.pageIndex) + chip.x, y: page.top + this.offsetY() + chip.y };
    return chipPlacement(anchor, size, { x: scroll.x, y: scroll.y, ...this.view.viewport() }, TUNABLES.layout.chipGapPx, marker.side);
  }

  /** The size of a floating control of the selected mark, `parts` touch targets wide. */
  private controlSize(parts: number): { width: number; height: number } {
    const { minTouchTargetPx, chipPaddingPx } = TUNABLES.layout;
    return { width: parts * minTouchTargetPx + 2 * chipPaddingPx, height: minTouchTargetPx + 2 * chipPaddingPx };
  }

  /** MRK-045, MRK-047: chip of the selected mark, next to its marker. */
  protected readonly chipState = computed(() => {
    const mark = this.selectedMark();
    if (mark === null || this.ui.pendingJump() !== null || this.stepperOpen() || this.textOpen()) {
      return null;
    }
    const { jumpChipButtons, markChipButtons } = TUNABLES.layout;
    const position = this.placeNearMark(mark, this.controlSize(mark.kind === 'jump' ? jumpChipButtons : markChipButtons));
    return position === null ? null : { mark, position };
  });
  /** ORG-016: the pass stepper, in the place of the chip. */
  protected readonly stepperState = computed(() => {
    const size = this.controlSize(TUNABLES.layout.stepperParts);
    const other = this.otherStepper();
    if (other !== null && other.shownTab === this.document().tabId && this.ui.popup()?.id === POPUP_PASS_STEPPER) {
      const jump = other.doc.systemMarks().jumps.find((j) => j.id === other.id);
      const box = this.systemsOf(other.pageIndex)[other.system - 1]?.box;
      const position = box ? this.placeNearAnchor({ pageIndex: other.pageIndex, y: box.y, height: box.height }, size) : null;
      return jump === undefined || position === null ? null : { doc: other.doc, id: jump.id, pass: jump.pass, position };
    }
    const jump = this.selectedJump();
    if (jump === null || !this.stepperOpen()) {
      return null;
    }
    const position = this.placeNearMark({ kind: 'jump', id: jump.id }, size);
    return position === null ? null : { doc: this.document(), id: jump.id, pass: jump.pass, position };
  });
  /** MRK-032: the text field, in the place of the chip. */
  protected readonly textState = computed(() => {
    const mark = this.selectedMark();
    if (mark === null || !this.textOpen()) {
      return null;
    }
    const { markTextWidthPx, minTouchTargetPx, stepperGapPx, chipPaddingPx } = TUNABLES.layout;
    const position = this.placeNearMark(mark, {
      width: markTextWidthPx + stepperGapPx + minTouchTargetPx + 2 * chipPaddingPx,
      height: minTouchTargetPx + 2 * chipPaddingPx,
    });
    return position === null ? null : { mark, text: findMark(this.document().systemMarks(), mark)?.text ?? '', position };
  });
  private readonly systemsByPage = computed(() => groupByPage<SystemInfo>(this.document().systems()));
  private readonly barsByPage = computed(() => groupByPage<Bar>(this.document().bars()));

  /** MRK-021: a tap on an end of a system, with a mark tool or while the other end of a jump is missing. */
  protected onZoneTap(pageIndex: number, zone: EndZone): void {
    const doc = this.document();
    const at = { pageIndex, system: zone.system };
    this.otherStepper.set(null);
    this.ui.deselect();
    if (this.chosenFile() !== null) {
      this.onOtherFileTap(at);
      return;
    }
    const marks = doc.systemMarks();
    const result = toolTap(this.markTool(), this.ui.pendingJump(), at, zone.end, marks);
    if (result === null) {
      return;
    }
    if (result.kind === 'pick') {
      this.ui.startPicking(result.pending, doc.tabId);
    } else if (result.kind === 'retarget') {
      if (doc.updateJump(result.id, { to: result.to })) {
        this.ui.cancelPicking();
        this.ui.select({ kind: 'jump', id: result.id });
      }
    } else if (doc.addMark(result.mark)) {
      if (result.mark.kind === 'jump') {
        this.finishJump(marks.nextJumpId);
      } else if (result.mark.kind === 'start' || result.mark.kind === 'stop') {
        this.ui.setOrgTool(null); // MRK-054: a file holds one of each, so the tool is done
      }
    }
  }

  /** ORG-016: the new jump is selected and its pass stepper opens; a rejected one stays half-defined. */
  private finishJump(id: number): void {
    this.tappedChip.set(null);
    this.ui.cancelPicking();
    this.ui.select({ kind: 'jump', id });
    this.ui.openPopup(POPUP_PASS_STEPPER);
  }

  /** MRK-037, MRK-038: the other end of a jump, tapped here while the chosen end is in another file. */
  private onOtherFileTap(at: { pageIndex: number; system: number }): void {
    const pending = this.ui.pendingJump();
    const chosen = this.session.sessionEntries().find((entry) => entry.id === this.ui.pendingTab());
    const doc = this.document();
    const file = this.nameOf(doc.tabId);
    if (pending === null || chosen === undefined || file === undefined) {
      return;
    }
    const { holder, result } = otherFileTap(
      pending,
      at,
      { file: chosen.ref.name, marks: chosen.document.systemMarks() },
      { file, marks: doc.systemMarks() },
    );
    const target = holder === 'chosen' ? chosen.document : doc;
    if (result.kind === 'retarget') {
      if (target.updateJump(result.id, { to: result.to })) {
        this.ui.cancelPicking();
      }
      return;
    }
    const id = target.systemMarks().nextJumpId;
    if (result.kind !== 'add' || !target.addMark(result.mark)) {
      return;
    }
    if (holder === 'tapped') {
      this.finishJump(id);
    } else {
      // the jump is stored in the other file: no file switch, the stepper opens here
      this.ui.cancelPicking();
      this.otherStepper.set({ doc: target, shownTab: doc.tabId, id, ...at });
      this.ui.openPopup(POPUP_PASS_STEPPER);
    }
  }

  private nameOf(tabId: string): string | undefined {
    return this.session.sessionEntries().find((entry) => entry.id === tabId)?.ref.name;
  }

  /** MRK-044 */
  protected selectMark(marker: MarkMarker): void {
    if (this.ui.pendingJump() === null && marker.mark !== null) {
      this.tappedChip.set(marker.key);
      this.ui.closePopup();
      this.ui.select(marker.mark);
    }
  }

  /** MRK-050: a long press goes to the other end of the jump, switching the file where that is in another one. */
  protected onMarkerLongPress(marker: MarkMarker): void {
    const { otherFile, otherJunction } = marker;
    if (otherFile === null) {
      if (otherJunction !== null) {
        this.view.scrollToJunction(this.document().bars(), otherJunction);
      }
      return;
    }
    const matches = this.session.sessionEntries().filter((entry) => entry.ref.name === otherFile.file && entry.document !== this.document());
    const target = matches.length === 1 ? matches[0]! : null;
    const index = target === null ? null : printIndex(otherFile.at, target.document.pageSystemCounts());
    if (target === null || index === null) {
      this.document().reject();
      return;
    }
    // junction k - 1 lies before system k, junction k behind it
    this.view.reveal.set({ tabId: target.id, junction: otherFile.side === 'left' ? index - 1 : index });
    this.session.setActive(target.id);
  }

  protected onClear(mark: MarkKey): void {
    this.document().removeMark(mark);
    this.ui.deselect();
  }

  protected onChangeTarget(): void {
    const jump = this.selectedJump();
    if (jump !== null) {
      this.ui.startPicking({ from: jump.from, editJumpId: jump.id }, this.document().tabId);
    }
  }

  protected confirmDraft(): void {
    void this.refine.confirm(this.document());
  }

  /**
   * ORG-020: tapping empty space (outside the ends of systems, the chip and the pass stepper) deselects. MRK-026: and cancels
   * a half-defined jump. ORG-034: and confirms a draft (the tool layer of a page sees its own taps).
   */
  protected onBackgroundClick(event: MouseEvent): void {
    if (event.target instanceof Element && event.target.closest('[data-tool-layer],[data-draft],[data-popup]') === null) {
      this.confirmDraft();
    }
    if (!(event.target instanceof Element) || event.target.closest('[data-zone],[data-chip],[data-popup]') === null) {
      this.ui.deselect();
      this.ui.cancelPicking();
    }
  }

  protected markersOf(pageIndex: number): readonly MarkMarker[] {
    return this.markersByPage().get(pageIndex) ?? NO_BARS;
  }

  protected systemsOf(pageIndex: number): readonly SystemInfo[] {
    return this.systemsByPage().get(pageIndex) ?? NO_BARS;
  }

  protected barsOf(pageIndex: number): readonly Bar[] {
    return this.barsByPage().get(pageIndex) ?? NO_BARS;
  }

  /** DET-016: a page that is not done or failed shows the processing icon. */
  protected isProcessing(pageIndex: number): boolean {
    const state = this.document().detection.states()[pageIndex];
    return state === 'pending' || state === 'running';
  }

  protected pageLeft(index: number): number {
    return this.view.pageLeft(index);
  }

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelSettle?.());
    // The selection belongs to one tab. A half-defined jump and its tool stay through a file switch (MRK-038).
    effect(() => {
      const tabId = this.document().tabId;
      untracked(() => {
        if (tabId) {
          this.ui.deselect();
          this.ui.refineDraft.set(null);
          this.ui.pendingRerun.set(null);
          this.otherStepper.set(null);
          if (this.ui.popup()?.id === POPUP_PASS_STEPPER) {
            this.ui.closePopup();
          }
          if (this.ui.pendingJump() === null) {
            this.ui.clearOrgTool();
          }
        }
      });
    });
    // A selected mark that was deleted is no longer selected.
    effect(() => {
      if (this.ui.selection() !== null && this.selectedMark() === null) {
        untracked(() => {
          this.ui.deselect();
          const popup = this.ui.popup()?.id;
          if (popup === POPUP_PASS_STEPPER || popup === POPUP_MARK_TEXT) {
            this.ui.closePopup(); // other popups (the marks list) stay open
          }
        });
      }
    });
    effect(() => {
      const scale = this.scale();
      const tabId = this.document().tabId;
      untracked(() => this.followScale(scale, tabId));
    });
    // DET-021: the first page in view that is still waiting becomes the next page to process.
    effect(() => {
      const doc = this.document();
      const states = doc.detection.states();
      const waiting = this.jobs().find((job) => job.inView && states[job.index] === 'pending');
      if (waiting) {
        untracked(() => this.detection.prioritize(doc, waiting.index));
      }
    });
    afterNextRender(() => {
      const element = this.scrollerRef().nativeElement;
      const measure = (): void => {
        const size = { width: element.clientWidth, height: element.clientHeight };
        // ANN-062: as on slides, the pages are not laid out anew for a view that only got lower while a text is written
        if (this.textEdit.editing()) {
          if (size.width === this.viewWidth && size.height < this.view.viewport().height) {
            return;
          }
          if (size.width !== this.viewWidth) {
            this.textEdit.commit();
          }
        }
        this.viewWidth = size.width;
        this.view.viewport.set(size);
      };
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        this.destroyRef.onDestroy(() => observer.disconnect());
      }
    });
    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.frame);
      cancelAnimationFrame(this.tween);
    });
    // ORG-005: page jumps requested by the controls.
    effect(() => {
      const request = this.view.scrollRequest();
      if (request && request.seq !== this.handledRequest) {
        this.handledRequest = request.seq;
        untracked(() => this.scrollTo(request.top, request.animate, request.left));
      }
    });
    // Restore the tab's scroll position once the sizer has its size (tab switch, first layout).
    effect(() => {
      const doc = this.document();
      this.sizerHeight();
      this.overflowWidth();
      const element = this.scrollerRef().nativeElement;
      queueMicrotask(() => {
        // read now: the position may have been set since (ORG-056), and the one before must not come back
        const target = doc.orgScroll();
        element.scrollLeft = target.x;
        element.scrollTop = target.y;
      });
    });
    // MRK-050: after the tab's own position is back, scroll to what a long press in another file asked for.
    effect(() => {
      const doc = this.document();
      const reveal = this.view.reveal();
      if (reveal !== null && reveal.tabId === doc.tabId && this.layout().length > 0 && this.view.viewport().height > 0) {
        queueMicrotask(() => {
          this.view.scrollToJunction(doc.bars(), reveal.junction);
          this.view.reveal.set(null);
        });
      }
    });
  }

  /** Instant, or a short rAF tween (ORG-005: at most `navigation.pageScrollMs`); instant with reduced motion. */
  private scrollTo(top: number, animate: boolean, left?: number): void {
    const element = this.scrollerRef().nativeElement;
    cancelAnimationFrame(this.tween);
    if (left !== undefined) {
      element.scrollLeft = left;
    }
    const from = element.scrollTop;
    if (!animate || this.device.prefersReducedMotion() || from === top) {
      element.scrollTop = top;
      return;
    }
    let start: number | null = null;
    const step = (now: number): void => {
      start ??= now;
      const t = Math.min(1, (now - start) / TUNABLES.navigation.pageScrollMs);
      element.scrollTop = from + (top - from) * (1 - (1 - t) * (1 - t));
      if (t < 1) {
        this.tween = requestAnimationFrame(step);
      }
    };
    this.tween = requestAnimationFrame(step);
  }

  /** First layout and tab changes settle at once; later scale changes wait for the zoom to stop. */
  private followScale(scale: number, tabId: string): void {
    if (scale <= 0) {
      return;
    }
    const settle = (): void => {
      this.cancelSettle = null;
      this.settledTab = tabId;
      this.scheduler.setViewKey([tabId, 'org', scale].join(KEY_SEPARATOR));
      this.settledScale.set(scale);
    };
    this.cancelSettle?.();
    this.cancelSettle = null;
    if (this.settledScale() === 0 || this.settledTab !== tabId) {
      settle();
    } else if (scale !== this.settledScale()) {
      this.cancelSettle = this.clock.schedule(TUNABLES.rendering.zoomSettleMs, settle);
    }
  }

  /** Stores the scroll offset per tab; throttled to animation frames, outside Angular reactivity. */
  protected onScroll(): void {
    if (this.frame) {
      return;
    }
    const doc = this.document();
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const element = this.scrollerRef().nativeElement;
      doc.orgScroll.set({ x: element.scrollLeft, y: element.scrollTop });
    });
  }
}
