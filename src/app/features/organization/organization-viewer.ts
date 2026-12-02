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

import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { markMarkers, printIndex, toolEnds, toolTap } from '../../core';
import type { Bar, EndZone, FileRef, MarkMarker, MarkTool, Point, Rect, SystemInfo } from '../../core';
import { DEVICE_INFO } from '../../ports/device-info';
import { CLOCK } from '../../state/clock';
import type { DocumentStore } from '../../state/document.store';
import { DetectionService } from '../../state/detection.service';
import { RefineService } from '../../state/refine.service';
import type { ProvisionalBar } from '../../state/detection-run';
import { OrgDisplayStore } from '../../state/org-display.store';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import { ResourceGovernor } from '../../state/resource-governor';
import { Scheduler } from '../../state/scheduler';
import { Icon } from '../shell/icon';
import { IconButton } from '../shell/icon-button';
import { BarTints } from './bar-tints';
import { BarsLayer } from './bars-layer';
import { barLines } from './bar-rows';
import { LABEL_FORMAT } from './label-format';
import { MarkText, POPUP_MARK_TEXT } from './mark-text';
import { SessionStore } from '../../state/session.store';
import { chipPlacement } from './chip-placement';
import { DeleteLayer } from './delete-layer';
import { RefineLayer } from './refine-layer';
import { MarkLayer } from './mark-layer';
import { MARK_TOOL_ENTRIES } from './mark-tools';
import { MarkMarkers } from './mark-markers';
import { PassStepper, POPUP_PASS_STEPPER } from './pass-stepper';
import { SelectionChip } from './selection-chip';
import { POPUP_DETECTION_PARAMS } from './detection-popups';
import { ParamsPreviewLayer } from './params-preview';
import { SystemFill } from './system-fill';
import { SystemLabels } from './system-labels';
import { PageTiles } from './page-tiles';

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
  imports: [PageTiles, BarTints, BarsLayer, MarkMarkers, MarkText, ParamsPreviewLayer, SystemFill, SystemLabels, SelectionChip, PassStepper, IconButton, Icon, TranslocoPipe, DeleteLayer, RefineLayer, MarkLayer],
  template: `
    @if (ui.pendingJump(); as pending) {
      <!-- MRK-022: the icon and its name ask for the end that is still missing -->
      @let missing = 'from' in pending ? 'target' : 'start';
      <div class="hint" role="status" data-testid="org-hint-bar" [attr.data-missing]="missing" [attr.aria-label]="(missing === 'target' ? 'a11y.chooseTarget' : 'a11y.chooseStart') | transloco">
        <app-icon class="prompt" [name]="missing === 'target' ? 'jumpEnd' : 'jump'" />
        <button appIconButton icon="cancel" labelKey="cancel" data-testid="org-hint-cancel" (pressed)="ui.cancelPicking()"></button>
      </div>
    }
    <div #scroller class="scroller" data-testid="org-viewer" (scroll)="onScroll()" (click)="onBackgroundClick($event)">
      <div class="sizer" data-testid="org-sizer" [style.width.px]="sizerWidth()" [style.height.px]="sizerHeight()">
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
        }
        @for (page of layout(); track $index) {
          <!-- A layer of its own below the overlay: blending only reaches the page where no other stacking context is between. -->
          <div class="blend" [style.top.px]="page.top + offsetY()" [style.left.px]="pageLeft($index)" [style.width.px]="page.width" [style.height.px]="page.height">
            @if (display.highlightSystems()) {
              <app-system-fill [systems]="systemsOf($index)" [scale]="scale()" />
            }
            @if (display.highlightBars()) {
              <app-bar-tints [bars]="barsOf($index)" [provisionalBars]="provisionalBarsOf($index)" [scale]="scale()" />
            }
            @if (display.numberSystems()) {
              <app-system-labels [systems]="systemsOf($index)" [numbers]="document().numbers()" [scale]="scale()" />
            }
          </div>
          <div class="overlay" [style.top.px]="page.top + offsetY()" [style.left.px]="pageLeft($index)" [style.width.px]="page.width" [style.height.px]="page.height">
            <app-bars-layer [bars]="barsOf($index)" [provisionalBars]="provisionalBarsOf($index)" [scale]="scale()" [lines]="lines()" />
            <app-mark-markers [attr.inert]="inert()" [markers]="markersOf($index)" [scale]="scale()" [size]="page" [selectedJumpId]="selectedJumpId()" (markerTap)="selectJump($event)" (markerLongPress)="onMarkerLongPress($event)" />
            @if (document().refinable($index)) {
              @if (ui.orgTool() === 'refine') {
                <app-refine-layer [document]="document()" [pageIndex]="$index" [size]="pageSizes()[$index]!" [scale]="scale()" />
              } @else if (ui.orgTool() === 'delete') {
                <app-delete-layer [systems]="systemsOf($index)" [scale]="scale()" (remove)="document().deleteSystem({ pageIndex: $index, system: $event })" />
              } @else if (zoneEnds().length > 0) {
                <app-mark-layer [systems]="systemsOf($index)" [scale]="scale()" [ends]="zoneEnds()" [pageIndex]="$index" [pending]="ui.pendingJump()" [pageSystemCounts]="document().pageSystemCounts()" (zoneTap)="onZoneTap($index, $event)" />
              }
            }
            @if (paramsOpen() && $index === previewPage()) {
              <app-params-preview [size]="page" [params]="shownParams()" />
            }
            @if (isProcessing($index)) {
              <span class="badge" role="img" [attr.data-testid]="'org-processing-' + $index" [attr.aria-label]="'a11y.processing' | transloco">
                <app-icon name="processing" />
              </span>
            }
          </div>
        }
        @let chip = chipState();
        @if (chip) {
          <app-selection-chip
            class="chip"
            [style.left.px]="chip.position.x"
            [style.top.px]="chip.position.y"
            (clear)="onClear(chip.jumpId)"
            (openPass)="ui.openPopup(passStepperId)"
            (openText)="ui.openPopup(textPopupId)"
            (changeTarget)="onChangeTarget(chip.jumpId)"
          />
        }
        @let confirmAt = confirmPosition();
        @if (confirmAt) {
          <button
            appIconButton
            data-draft
            data-testid="refine-confirm"
            icon="confirm"
            labelKey="confirm"
            class="chip confirm"
            [style.left.px]="confirmAt.x"
            [style.top.px]="confirmAt.y"
            (pressed)="confirmDraft()"
          ></button>
        }
        @let stepper = stepperState();
        @if (stepper) {
          <app-pass-stepper
            class="chip"
            [style.left.px]="stepper.position.x"
            [style.top.px]="stepper.position.y"
            [pass]="stepper.pass"
            (passChange)="document().updateJump(stepper.id, { pass: $event })"
          />
        }
        @let field = textState();
        @if (field) {
          <app-mark-text
            class="chip"
            [style.left.px]="field.position.x"
            [style.top.px]="field.position.y"
            [text]="field.text"
            (textChange)="document().updateJump(field.id, { text: $event })"
            (closed)="ui.closePopup()"
          />
        }
      </div>
      <div data-testid="org-hint-space" [style.height.px]="hintSpace()"></div>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; width: 100%; height: 100%; background: var(--cm-canvas-grey); }
    /* ORG-015: its own row above the scroller, so it never covers the first bar. */
    .hint { flex: none; display: flex; justify-content: flex-end; align-items: center; min-height: var(--cm-hint-bar-height); background: var(--cm-accent); color: var(--cm-on-accent); }
    .hint button { color: var(--cm-on-accent); }
    .prompt { margin: 0 auto 0 var(--cm-marker-gap); transform: rotate(var(--cm-marker-rotation)); }
    .scroller { width: 100%; flex: 1 1 0; min-height: 0; overflow: auto; -webkit-overflow-scrolling: touch; }
    .sizer { position: relative; min-width: 100%; }
    .page { position: absolute; background: var(--cm-paper); }
    .tiles { position: absolute; }
    /* Above the tile canvases: bars, jump markers, the size preview and the processing icon of a page (ORG-008, ORG-018, ORG-049, DET-016). */
    /* z-index: the tile canvases use 0 and 1, so both layers need 2 to paint above them; the overlay comes second and is on top. */
    /* ORG-026..ORG-029: system fill, bar tint and numbers are multiplied onto the page: the print stays visible. */
    .blend { position: absolute; z-index: 2; pointer-events: none; mix-blend-mode: multiply; }
    .overlay { position: absolute; z-index: 2; pointer-events: none; }
    .chip { position: absolute; z-index: 3; }
    .confirm { background: var(--cm-bar-bg); border-radius: var(--cm-chip-radius); box-shadow: 0 1px 4px rgb(0 0 0 / 0.3); }
    .badge { position: absolute; top: var(--cm-page-badge-inset); right: var(--cm-page-badge-inset); color: var(--cm-icon); display: inline-flex; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationViewer {
  readonly document = input.required<DocumentStore>();

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly destroyRef = inject(DestroyRef);
  private readonly clock = inject(CLOCK);
  private readonly scheduler = inject(Scheduler);
  private readonly governor = inject(ResourceGovernor);
  private cancelSettle: (() => void) | null = null;
  private settledTab = '';
  private readonly view = inject(OrgViewStore);
  protected readonly display = inject(OrgDisplayStore);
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
  protected readonly sizerWidth = this.view.sizerWidth;
  protected readonly sizerHeight = this.view.sizerHeight;
  protected readonly offsetY = this.view.offsetY;
  /** ORG-003: scale = fit-width scale of the widest page times the zoom. */
  readonly scale = this.view.scale;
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
  private readonly refine = inject(RefineService);
  /** While a tool is active or a jump half-defined, the markers take no taps. */
  protected readonly inert = computed(() => (this.ui.orgTool() === null && this.ui.pendingJump() === null ? null : ''));
  private readonly markTool = computed<MarkTool | null>(() => MARK_TOOL_ENTRIES.find((e) => e.tool === this.ui.orgTool())?.tool ?? null);
  /** MRK-020, MRK-021: the ends of the systems that take a tap now. */
  protected readonly zoneEnds = computed(() => toolEnds(this.markTool(), this.ui.pendingJump()));
  /** ORG-034: the confirm icon next to the draft. */
  protected readonly confirmPosition = computed(() => {
    const draft = this.ui.refineDraft();
    if (draft === null || draft.saving || !this.document().refinable(draft.pageIndex)) {
      return null;
    }
    const size = TUNABLES.layout.minTouchTargetPx;
    return this.placeNearAnchor({ pageIndex: draft.pageIndex, ...draft.rect }, { width: size, height: size });
  });
  protected readonly lines = computed(() => barLines(this.document().systemMarks(), this.document().systems(), this.document().pageSystemCounts()));
  private readonly markers = computed(() => {
    const doc = this.document();
    return markMarkers({
      marks: doc.systemMarks(),
      systems: doc.systems(),
      pageSystemCounts: doc.pageSystemCounts(),
      positions: doc.markPositions(),
      format: LABEL_FORMAT,
      jumpColors: TUNABLES.colors.jumpPalette.length,
      bookmarkColors: TUNABLES.colors.bookmarkPalette.length,
      numbersIn: (reference) => this.numbersIn(reference),
    });
  });
  private readonly markersByPage = computed(() => groupByPage<MarkMarker>(this.markers()));
  /**
   * MRK-029: while no hint row is shown, content that scrolls keeps the row's height free below, so the scroll range does not
   * change with the row and the page does not move at the end of the file.
   */
  protected readonly hintSpace = computed(() =>
    this.ui.pendingJump() === null && this.sizerHeight() > this.view.viewport().height ? TUNABLES.layout.hintBarHeightPx : 0,
  );
  /** ORG-020: the selected jump while it exists. */
  private readonly selectedJump = computed(() => {
    const selection = this.ui.selection();
    return selection?.kind === 'jump' ? (this.document().systemMarks().jumps.find((j) => j.id === selection.id) ?? null) : null;
  });
  protected readonly selectedJumpId = computed(() => this.selectedJump()?.id ?? null);
  private readonly stepperOpen = computed(() => this.ui.popup()?.id === POPUP_PASS_STEPPER && this.selectedJump() !== null);
  private readonly textOpen = computed(() => this.ui.popup()?.id === POPUP_MARK_TEXT && this.selectedJump() !== null);
  protected readonly textPopupId = POPUP_MARK_TEXT;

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

  /** ORG-020: next to the system of the jump's start marker, else of its other end. */
  private placeNearJump(jumpId: number, size: { width: number; height: number }): Point | null {
    const own = this.markers().filter((m) => m.jumpId === jumpId);
    const marker = own.find((m) => m.role === 'origin') ?? own[0];
    return marker === undefined ? null : this.placeNearAnchor({ pageIndex: marker.pageIndex, y: marker.box.y, height: marker.box.height }, size);
  }

  /** The size of a floating control of the selected jump, `parts` touch targets wide. */
  private controlSize(parts: number): { width: number; height: number } {
    const { minTouchTargetPx, chipPaddingPx } = TUNABLES.layout;
    return { width: parts * minTouchTargetPx + 2 * chipPaddingPx, height: minTouchTargetPx + 2 * chipPaddingPx };
  }

  /** ORG-020: chip of the selected jump, next to its start marker. */
  protected readonly chipState = computed(() => {
    const jump = this.selectedJump();
    if (jump === null || this.ui.pendingJump() !== null || this.stepperOpen() || this.textOpen()) {
      return null;
    }
    const position = this.placeNearJump(jump.id, this.controlSize(TUNABLES.layout.jumpChipButtons));
    return position === null ? null : { jumpId: jump.id, position };
  });
  /** ORG-016: the pass stepper, in the place of the chip. */
  protected readonly stepperState = computed(() => {
    const jump = this.selectedJump();
    if (jump === null || !this.stepperOpen()) {
      return null;
    }
    const position = this.placeNearJump(jump.id, this.controlSize(TUNABLES.layout.stepperParts));
    return position === null ? null : { id: jump.id, pass: jump.pass, position };
  });
  /** MRK-032: the text field, in the place of the chip. */
  protected readonly textState = computed(() => {
    const jump = this.selectedJump();
    if (jump === null || !this.textOpen()) {
      return null;
    }
    const { markTextWidthPx, minTouchTargetPx, stepperGapPx, chipPaddingPx } = TUNABLES.layout;
    const position = this.placeNearJump(jump.id, {
      width: markTextWidthPx + stepperGapPx + minTouchTargetPx + 2 * chipPaddingPx,
      height: minTouchTargetPx + 2 * chipPaddingPx,
    });
    return position === null ? null : { id: jump.id, text: jump.text ?? '', position };
  });
  private readonly systemsByPage = computed(() => groupByPage<SystemInfo>(this.document().systems()));
  private readonly barsByPage = computed(() => groupByPage<Bar>(this.document().bars()));
  private readonly provisionalByPage = computed(() => groupByPage<ProvisionalBar>(this.document().provisionalBars()));

  /** MRK-021: a tap on an end of a system, with a mark tool or while the other end of a jump is missing. */
  protected onZoneTap(pageIndex: number, zone: EndZone): void {
    const doc = this.document();
    const marks = doc.systemMarks();
    const result = toolTap(this.markTool(), this.ui.pendingJump(), { pageIndex, system: zone.system }, zone.end, marks);
    this.ui.deselect();
    if (result === null) {
      return;
    }
    if (result.kind === 'pick') {
      this.ui.startPicking(result.pending);
    } else if (result.kind === 'retarget') {
      if (doc.updateJump(result.id, { to: result.to })) {
        this.ui.cancelPicking();
        this.ui.select({ kind: 'jump', id: result.id });
      }
    } else if (doc.addMark(result.mark) && result.mark.kind === 'jump') {
      // ORG-016: the new jump is selected and its pass stepper opens; a rejected one stays half-defined
      this.ui.cancelPicking();
      this.ui.select({ kind: 'jump', id: marks.nextJumpId });
      this.ui.openPopup(POPUP_PASS_STEPPER);
    }
  }

  /** ORG-020 */
  protected selectJump(id: number): void {
    if (this.ui.pendingJump() === null) {
      this.ui.closePopup();
      this.ui.select({ kind: 'jump', id });
    }
  }

  /** ORG-019: long press scrolls to the other end of the jump. */
  protected onMarkerLongPress(marker: MarkMarker): void {
    if (marker.otherJunction !== null) {
      this.view.scrollToJunction(this.document().bars(), marker.otherJunction);
    }
  }

  /** MRK-051: the playing-order numbers of a system of another open file; null while that file is not open. */
  private numbersIn(reference: FileRef): readonly number[] | null {
    const other = this.session.sessionEntries().find((entry) => entry.ref.name === reference.file)?.document;
    const index = other === undefined ? null : printIndex(reference, other.pageSystemCounts());
    return other === undefined || index === null ? null : (other.numbers()[index - 1] ?? null);
  }

  protected onClear(jumpId: number): void {
    this.document().removeMark({ kind: 'jump', id: jumpId });
    this.ui.deselect();
  }

  protected onChangeTarget(jumpId: number): void {
    const jump = this.document().systemMarks().jumps.find((j) => j.id === jumpId);
    if (jump !== undefined) {
      this.ui.startPicking({ from: jump.from, editJumpId: jumpId });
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

  protected provisionalBarsOf(pageIndex: number): readonly ProvisionalBar[] {
    return this.provisionalByPage().get(pageIndex) ?? NO_BARS;
  }

  /** DET-016: a page that is not done or failed shows the processing icon. */
  protected isProcessing(pageIndex: number): boolean {
    const state = this.document().detection.states()[pageIndex];
    return state === 'pending' || state === 'running';
  }

  protected pageLeft(index: number): number {
    return (this.sizerWidth() - (this.layout()[index]?.width ?? 0)) / 2;
  }

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelSettle?.());
    // The selection and a half-defined jump belong to one tab.
    effect(() => {
      const tabId = this.document().tabId;
      untracked(() => {
        if (tabId) {
          this.ui.deselect();
          this.ui.cancelPicking();
          this.ui.clearOrgTool();
          this.ui.pendingRerun.set(null);
        }
      });
    });
    // A selected jump that was deleted is no longer selected.
    effect(() => {
      const selection = this.ui.selection();
      const exists = selection?.kind === 'jump' && this.selectedJump() !== null;
      if (selection?.kind === 'jump' && !exists) {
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
      const element = this.scroller().nativeElement;
      const measure = (): void => this.view.viewport.set({ width: element.clientWidth, height: element.clientHeight });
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
        untracked(() => this.scrollTo(request.top, request.animate));
      }
    });
    // Restore the tab's scroll position once the sizer has its size (tab switch, first layout).
    effect(() => {
      const doc = this.document();
      this.sizerHeight();
      this.sizerWidth();
      const target = untracked(() => doc.orgScroll());
      const element = this.scroller().nativeElement;
      queueMicrotask(() => {
        element.scrollLeft = target.x;
        element.scrollTop = target.y;
      });
    });
  }

  /** Instant, or a short rAF tween (ORG-005: at most `navigation.pageScrollMs`); instant with reduced motion. */
  private scrollTo(top: number, animate: boolean): void {
    const element = this.scroller().nativeElement;
    cancelAnimationFrame(this.tween);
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
      const element = this.scroller().nativeElement;
      doc.orgScroll.set({ x: element.scrollLeft, y: element.scrollTop });
    });
  }
}
