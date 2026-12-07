import { computed, linkedSignal, signal } from '@angular/core';
import { Subject } from 'rxjs';
import type { Observable } from 'rxjs';

import { TUNABLES } from '../../config/tunables';
import {
  EMPTY_SYSTEM_MARKS,
  FIT_VIEW,
  addMark,
  applyMarkChange,
  computeBars,
  computePaddings,
  derivePlayingOrderInput,
  findEntryForSystem,
  flattenSystems,
  forcedBreaks,
  insertMarksOfSystem,
  insertSystem,
  CURRENT_SCHEMA_VERSION,
  applyAction,
  applyEditAction,
  applyTextAction,
  generatePlayingOrder,
  isComplete,
  isProvisional,
  junctionCount,
  positionInput,
  isProcessed,
  keepEffectiveStop,
  setMarkText,
  markChange,
  markPositions,
  migrateMarksV1,
  buildSlides,
  paddedArea,
  pagesOfChange,
  printIndex,
  referenceWidth,
  slideFrames,
  refinablePage,
  removeMark,
  removeMarksOfSystem,
  removeSystem,
  rerunPage,
  slideIndexOfEntry,
  systemNumbers,
  updateJump,
  usablePrefix,
  slideBoundaries,
} from '../core';
import type {
  AnnotationSet, DetectedPage, DetectionParams, EditAction, EmbeddedMetadata, InkStroke, MarkChange, MetadataPage, MarkKey, NewMark, Orientation, PageBreak, Point,
  Rect, SlidePlan, StampAction, StampNote, SystemGeom, SystemMarks, SystemRef, TextAction, TextNote, UndoAction, V1Marks, ViewState,
  PageImageWidths,
} from '../core';
import type { PdfDocumentHandle, PdfOpenError, PdfPageInfo, PdfRenderer } from '../ports/pdf-renderer';
import { DetectionRun } from './detection-run';
import { EditHistoryStore } from './edit-history.store';
import { NO_RATIO_DEFAULTS } from './ratio-defaults';
import type { RatioDefaults } from './ratio-defaults';
import type { PageResult, ProvisionalBar } from './detection-run';

/** `restoring`: a tab of the previous session that has no file yet (FIL-011, FIL-013). */
export type DocumentStatus = 'restoring' | 'loading' | 'ready' | 'error';
export type DocumentErrorCode = PdfOpenError;
/** SLD-012: `entry` = index into the playing order of the first entry on the current slide, `system` = that entry's system. */
interface SlidePosition {
  readonly entry: number;
  readonly system: number;
}
/** SLD-015: per-PDF aspect-ratio overrides, in memory (saving comes in M15). */
type RatioOverride = { readonly [O in Orientation]?: number };
/** ANN-011: what M15 (autosave) listens to; `t` is the clock time of the event. */
export interface DocChange {
  readonly type: 'change' | 'strokeStart' | 'strokeEnd';
  readonly t: number;
}
const NO_STROKES: readonly InkStroke[] = [];
const NO_TEXTS: readonly TextNote[] = [];
const NO_STAMPS: readonly StampNote[] = [];

/** The annotations of a list by their page, in the order of the list. */
function byPageOf<T extends { readonly pageIndex: number }>(all: readonly T[]): Map<number, T[]> {
  const byPage = new Map<number, T[]>();
  for (const one of all) {
    const list = byPage.get(one.pageIndex);
    if (list) {
      list.push(one);
    } else {
      byPage.set(one.pageIndex, [one]);
    }
  }
  return byPage;
}
const NO_MARK_CHANGE: MarkChange = { removed: [], added: [] };

/**
 * One per tab (FIL-005). Holds the pdf.js handle and lightweight page data; later milestones add position,
 * zoom, marks. Never keeps the PDF bytes (FIL-015).
 */
export class DocumentStore {
  private readonly handleSignal = signal<PdfDocumentHandle | null>(null);
  private readonly pageInfosSignal = signal<readonly PdfPageInfo[]>([]);
  private readonly statusSignal = signal<DocumentStatus>('loading');
  private readonly errorCodeSignal = signal<DocumentErrorCode | null>(null);

  /** Status markers of FIL-003; set by later milestones (saving, read-only files, lost access). */
  readonly unsaved = signal(false);
  readonly readOnly = signal(false);
  /** FIL-016: writing needs a permission the browser can only ask for in a user gesture; the next click on the tab asks. */
  readonly needsWriteAccess = signal(false);
  /**
   * NFR-020: false while another file is the current one; then nothing rendered of this document is kept. Set by
   * `SessionStore`, the one place that knows the current file.
   */
  shown = true;
  /** DET-036: per page, the pixel widths of its pictures as the file describes them; null until read, or when unreadable. */
  pageImageWidths: readonly PageImageWidths[] | null = null;

  /** FIL-034: the autosave waits for the answer to the overwrite question, or was declined; nothing is written. */
  readonly saveHeld = signal(false);
  /** FIL-010: the last save failed; shown as the error icon. */
  readonly saveFailed = signal(false);
  readonly needsReopen = signal(false);

  /** Organization mode view state, kept per tab (ORG-006): zoom relative to the default fit (fit-page), scroll offset in CSS px. */
  readonly orgZoom = signal(1);
  readonly orgScroll = signal<Point>({ x: 0, y: 0 });
  /** FIL-014: the stored organization position (page, display-space offset below its top) until the viewer has applied it. */
  readonly orgRestore = signal<{
    readonly page: number;
    readonly offset: number;
    /** ORG-056: show an area of this size (page points) around `centerX`, from `offset` down, zoomed to fit the view. */
    readonly slide?: { readonly width: number; readonly height: number; readonly centerX: number };
  } | null>(null);

  /** Background detection of this document (M10); filled by `DetectionService`. */
  readonly detection = new DetectionRun();

  /**
   * DET-030: values changed in the parameter popup and not yet run, made on page `pageIndex`; the next rerun takes them.
   * Opening the popup again or moving to another page drops them. Never saved.
   */
  readonly paramsEdit = signal<{ readonly pageIndex: number; readonly params: DetectionParams } | null>(null);

  /** DET-019: only pages inside the usable prefix feed numbering, slides and interactive bars. */
  readonly pagesUsable = computed<readonly DetectedPage[]>(() => {
    const prefix = usablePrefix(this.detection.states());
    return this.detection
      .pages()
      .slice(0, prefix)
      .filter((p): p is DetectedPage => p !== null);
  });
  readonly systems = computed(() => flattenSystems(this.pagesUsable()));
  readonly junctionCount = computed(() => junctionCount(this.pagesUsable()));
  readonly bars = computed(() => computeBars(this.pagesUsable()));
  /** DET-021: bars of pages that are done but outside the usable prefix, shown dimmed and inert. */
  readonly provisionalBars = computed<readonly ProvisionalBar[]>(() => {
    const states = this.detection.states();
    return this.detection.pages().flatMap((page, i) =>
      page !== null && isProvisional(i, states)
        ? computeBars([page]).map((bar) => ({ ...bar, junction: -1, provisional: true as const }))
        : [],
    );
  });
  /** DET-015: a re-run in the background; the active run above stays displayed until it completes and is adopted. */
  readonly candidate = signal<DetectionRun | null>(null);
  /** ORG-032: while a re-run is going on the progress is the candidate's. */
  readonly detectionProgress = computed(() => {
    const states = (this.candidate() ?? this.detection).states();
    return { done: states.filter(isProcessed).length, total: states.length };
  });
  readonly detectionComplete = computed(() => this.candidate() === null && isComplete(this.detection.states()));
  /** DET-038: the active run was cancelled before it reached every page, and no rerun has filled the gaps. */
  private readonly detectionPartial = computed(() => this.detection.states().includes('skipped'));
  /**
   * SAV-012, SAV-020: the active run has a result that a save writes. A cancelled run counts with at least one processed
   * page; waiting V1 marks keep the embedded data as it is while pages are missing (DEC-155).
   */
  readonly detectionSavable = computed(() => {
    const states = this.detection.states();
    return isComplete(states) && states.some(isProcessed) && !(this.detectionPartial() && this.marksPending());
  });

  /** Systems per page of the usable prefix, indexed by page: the layout the marks are read against. */
  readonly pageSystemCounts = computed<readonly number[]>(
    () => {
      const counts = new Array<number>(this.detection.states().length).fill(0);
      for (const page of this.pagesUsable()) {
        counts[page.pageIndex] = page.systems.length;
      }
      return counts;
    },
    // A re-run that finds the same layout changes nothing that depends on it.
    { equal: (a, b) => a.length === b.length && a.every((n, i) => n === b[i]) },
  );

  private readonly marksSignal = signal<SystemMarks>(EMPTY_SYSTEM_MARKS);
  private readonly pendingV1Signal = signal<V1Marks | null>(null);
  /**
   * DEC-154: waiting V1 marks, migrated once the active detection run is complete (a re-run in the background does not
   * matter). A run without any system would drop them all, so they keep waiting and the file keeps its data (DEC-156).
   */
  private readonly migratedV1Marks = computed<SystemMarks | null>(() => {
    const pending = this.pendingV1Signal();
    if (pending === null || !this.activeRunComplete() || this.detectionPartial()) {
      return null;
    }
    const counts = this.pageSystemCounts();
    return counts.every((n) => n === 0) ? null : migrateMarksV1(pending, counts, TUNABLES.playingOrder.maxLength);
  });
  /** SAV-015: the marks of this tab on their systems; this is what is saved. */
  readonly systemMarks = computed(() => {
    const marks = this.migratedV1Marks() ?? this.marksSignal();
    // MRK-055: which of several stops of older data is the effective one needs the systems of the whole file
    return this.detectionComplete() ? keepEffectiveStop(marks, this.pageSystemCounts(), TUNABLES.playingOrder.maxLength) : marks;
  });
  /** V1 marks are still waiting: mark edits are rejected, and a save leaves the embedded data as it is (DEC-155). */
  readonly marksPending = computed(() => this.pendingV1Signal() !== null && this.migratedV1Marks() === null);
  /** The marks as the replay takes them, for the positions and the order of the marks list. */
  readonly positionInput = computed(() => positionInput(this.systemMarks(), this.pageSystemCounts()));
  /**
   * FIL-051: while the player is here through a jump from another file, the playing order starts at its target instead of
   * the start mark. Set by the cross-file playback only; never saved.
   */
  readonly arrival = signal<SystemRef | null>(null);
  private readonly orderInput = computed(() => {
    const counts = this.pageSystemCounts();
    const input = derivePlayingOrderInput(this.systemMarks(), counts, TUNABLES.playingOrder.maxLength);
    const arrival = this.arrival();
    const target = arrival === null ? null : printIndex(arrival, counts);
    return target === null ? input : { ...input, startJunction: target - 1 };
  });
  /** MRK-016: systems per page of the pages read so far, from the first page on: what a reference into this file sees. */
  readonly knownSystemCounts = computed<readonly number[]>(() => {
    const pages = this.detection.pages();
    const states = this.detection.states();
    // DET-038: the count of a skipped page is unknown, so what is known ends before it
    const skipped = states.indexOf('skipped');
    const read = skipped < 0 ? usablePrefix(states) : Math.min(skipped, usablePrefix(states));
    return Array.from({ length: read }, (_, i) => pages[i]?.systems.length ?? 0);
  });
  /** SAV-015: the marks as set by edits, without the migration of waiting V1 marks: what a user changes. */
  readonly editedMarks = computed(() => this.marksSignal());
  /** Transient: set to a fresh object on every rejected edit so the UI can flash an error icon; no text. */
  private readonly lastRejectedSignal = signal<{ readonly seq: number } | null>(null);
  readonly lastRejected = this.lastRejectedSignal.asReadonly();
  private rejectedSeq = 0;

  readonly playingOrder = computed(() => generatePlayingOrder(this.orderInput()));
  readonly numbers = computed(() => systemNumbers(this.playingOrder(), this.junctionCount()));
  readonly forcedBreakAfter = computed(() => forcedBreaks(this.playingOrder(), new Set(this.orderInput().breaks)));
  /** ORG-018, ORG-021: where jumps, breaks and stops are met in the playing order (playing-order numbers, never print numbers). */
  readonly markPositions = computed(() =>
    markPositions(
      this.positionInput(),
      this.junctionCount(),
      TUNABLES.playingOrder.maxLength,
      this.orderInput().startJunction,
      // the left side of system k is junction k - 1
      this.systemMarks().bookmarks.flatMap(({ at }) => {
        const index = printIndex(at, this.pageSystemCounts());
        return index === null ? [] : [index - 1];
      }),
    ),
  );

  /** DET-010: padding per usable page, in the order of `pagesUsable`. */
  readonly paddings = computed(() => computePaddings(this.pagesUsable(), TUNABLES.detection.fallbackPaddingPageHeightRatio));
  /** Systems with their padded areas; the padding is matched to a system's page by `pageIndex`, never by position. */
  readonly geoms = computed<readonly SystemGeom[]>(() => {
    const pages = this.pagesUsable();
    const paddings = this.paddings();
    const slotOf = new Map(pages.map((page, slot) => [page.pageIndex, slot]));
    return this.systems().flatMap((system) => {
      const slot = slotOf.get(system.pageIndex);
      const page = slot === undefined ? undefined : pages[slot];
      const padding = slot === undefined ? undefined : paddings[slot];
      return page && padding !== undefined
        ? [{ index: system.index, pageIndex: system.pageIndex, box: system.box, padded: paddedArea(system.box, padding, page) }]
        : [];
    });
  });
  /** SLD-002 */
  readonly slideWidth = computed(() => referenceWidth(this.geoms()));

  /** SLD-032: the slides per page of this file, stored in it. */
  readonly pageBreak = signal<PageBreak>('off');
  /** SLD-015, SLD-020: the override beats the screen ratio; SLD-027: n slides per page take the full screen's ratio. */
  readonly ratioOverride = signal<RatioOverride>({});
  readonly orientation = computed(() => this.ratioDefaults.orientation());
  readonly aspectRatio = computed(() => {
    const orientation = this.orientation();
    if (typeof this.pageBreak() === 'number') {
      return this.ratioDefaults.fullScreenRatio(orientation);
    }
    return this.ratioOverride()[orientation] ?? this.ratioDefaults.screenRatio(orientation);
  });

  /** SLD-003; no systems (or an unusable ratio) means no slides. */
  readonly slides = computed<readonly SlidePlan[]>(() => {
    const geoms = this.geoms();
    const slideWidth = this.slideWidth();
    if (geoms.length === 0 || slideWidth <= 0) {
      return [];
    }
    return buildSlides(
      {
        entries: this.playingOrder().entries,
        forcedBreakAfter: this.forcedBreakAfter(),
        systems: geoms,
        slideWidth,
        aspectRatio: this.aspectRatio(),
      },
      this.pageBreak(),
    );
  });
  /**
   * SLD-034: the slide breaks that the slides per page add, by junction as in `slideBoundaries`. Empty while they are off;
   * a junction with a slide break of the user has that one only.
   */
  readonly addedBreaks = computed<ReadonlyMap<number, number>>(() => {
    if (this.pageBreak() === 'off') {
      return new Map();
    }
    const own = new Set(this.orderInput().breaks);
    return new Map([...slideBoundaries(this.slides(), this.playingOrder().entries)].filter(([junction]) => !own.has(junction)));
  });
  readonly slideCount = computed(() => this.slides().length);
  /** ORG-052..ORG-055: the rectangles that mark the slides, per page. */
  readonly slideFrames = computed(() => {
    const { numberSizePt, numberAdvanceEm, numberInsetPt, sameAreaPt, lines } = TUNABLES.layout.slideFrame;
    return slideFrames(this.slides(), this.pageInfos().length, {
      colors: TUNABLES.colors.slideFrame.length,
      styles: lines.length,
      separator: TUNABLES.layout.numberSeparator,
      sizePt: numberSizePt,
      advanceEm: numberAdvanceEm,
      insetPt: numberInsetPt,
      sameAreaPt,
    });
  });
  /** SLD-016: shown as "n+" until detection is complete. */
  readonly slideCountIsFinal = computed(() => this.detectionComplete());

  /**
   * SLD-012: follows the system, not the entry, when the playing order changes; a new ratio or orientation leaves the entries
   * (and so the entry) untouched.
   */
  private readonly positionSignal = linkedSignal<readonly number[], SlidePosition>({
    source: () => this.playingOrder().entries,
    computation: (entries, previous) => {
      if (!previous) {
        return { entry: 0, system: entries[0] ?? 1 };
      }
      const entry = findEntryForSystem(entries, previous.value.system);
      return { entry: Math.max(0, entry), system: previous.value.system };
    },
  });
  readonly position = this.positionSignal.asReadonly();
  readonly currentSlideIndex = computed(() => Math.max(0, slideIndexOfEntry(this.slides(), this.position().entry)));

  private slideChanged = false;

  /** ORG-056: whether another slide than the first is shown, or was since the file was opened. */
  movedInSlides(): boolean {
    return this.slideChanged || this.currentSlideIndex() > 0;
  }

  /** SLD-018: zoom and pan of the slide on display, per tab; back to fit on every slide change (NAV-015). */
  readonly slideView = signal<ViewState>(FIT_VIEW);

  /** Every page has a final detection state (the state list is empty before detection starts, which does not count). */
  readonly detectionFinished = computed(() => this.hasCompleteDetection());

  /** The tab has no file yet (FIL-011, FIL-013). */
  markRestoring(): void {
    this.statusSignal.set('restoring');
  }

  /** FIL-014: back to the slide whose first entry shows `system`; a system that is no longer in the playing order gives the first slide. */
  restorePosition(system: number): void {
    const entries = this.playingOrder().entries;
    const found = findEntryForSystem(entries, system);
    const entry = Math.max(0, found);
    const target = entries[entry];
    if (target !== undefined) {
      this.slideView.set(FIT_VIEW);
      this.positionSignal.set({ entry, system: target });
    }
  }

  /**
   * ORG-057: shows the first slide with the first of `systems` that is played; the slide on display stays where that is
   * the one, or none is played. The position becomes that system, so that it stays on the slide after a new slide plan.
   */
  showFirstSlideWith(systems: readonly number[]): void {
    const entries = this.playingOrder().entries;
    const system = systems.find((s) => entries.includes(s));
    if (system === undefined) {
      return;
    }
    const entry = entries.indexOf(system);
    const index = slideIndexOfEntry(this.slides(), entry);
    if (index >= 0 && index !== this.currentSlideIndex()) {
      this.slideView.set(FIT_VIEW);
      this.slideChanged = true;
      this.positionSignal.set({ entry, system });
    }
  }

  /** NAV-020: clamps to the existing slides; the position becomes the slide's first entry. */
  goToSlide(index: number): void {
    const slides = this.slides();
    const target = Math.min(Math.max(0, Math.trunc(index)), slides.length - 1);
    const slide = slides[target];
    const system = slide ? this.playingOrder().entries[slide.entryStart] : undefined;
    if (slide && system !== undefined) {
      if (target !== this.currentSlideIndex()) {
        this.slideView.set(FIT_VIEW);
        this.slideChanged = true;
      }
      this.positionSignal.set({ entry: slide.entryStart, system });
    }
  }

  private readonly strokesSignal = signal<readonly InkStroke[]>(NO_STROKES);
  /** ANN-015: the undo histories of this document, one per mode, cleared on dispose. */
  readonly edits = new EditHistoryStore(TUNABLES.history.depth);
  private readonly changeSubject = new Subject<DocChange>();

  /**
   * Ink of this tab, oldest first, in memory only (saving comes in M15). Strokes are stored exactly as received: PDF
   * user space of their page, and nothing here moves a stroke to another page or changes its points. SAV-007, ANN-009
   */
  readonly strokes = this.strokesSignal.asReadonly();
  /** ANN-006: the add/erase history, the one of annotation mode; `canUndo`, `canRedo`, `undo` and `redo` act on it. */
  readonly history = this.edits.annotation.history;
  readonly canUndo = this.edits.annotation.canUndo;
  readonly canRedo = this.edits.annotation.canRedo;
  readonly strokesByPage = computed(() => byPageOf(this.strokesSignal()));
  private readonly textsSignal = signal<readonly TextNote[]>(NO_TEXTS);
  /** ANN-040: the text annotations of this tab, the topmost last. */
  readonly texts = this.textsSignal.asReadonly();
  private readonly textsByPage = computed(() => byPageOf(this.textsSignal()));
  private readonly stampsSignal = signal<readonly StampNote[]>(NO_STAMPS);
  /** ANN-032: the stamps of this tab, the topmost last. */
  readonly stamps = this.stampsSignal.asReadonly();
  private readonly stampsByPage = computed(() => byPageOf(this.stampsSignal()));
  /** Document changes and stroke start/end, for autosave (M15). Completes when the tab is disposed. */
  readonly changes: Observable<DocChange> = this.changeSubject.asObservable();

  readonly handle = this.handleSignal.asReadonly();
  readonly pageInfos = this.pageInfosSignal.asReadonly();
  readonly status = this.statusSignal.asReadonly();
  readonly errorCode = this.errorCodeSignal.asReadonly();

  constructor(
    readonly tabId: string,
    private readonly renderer: PdfRenderer,
    private readonly ratioDefaults: RatioDefaults = NO_RATIO_DEFAULTS,
    private readonly now: () => number = () => 0,
  ) {}

  strokesOfPage(pageIndex: number): readonly InkStroke[] {
    return this.strokesByPage().get(pageIndex) ?? NO_STROKES;
  }

  /** ANN-006: one undo step; a stroke whose id is already present is ignored. */
  addStroke(stroke: InkStroke): void {
    if (this.strokesSignal().some((s) => s.id === stroke.id)) {
      return;
    }
    this.record({ kind: 'add', stroke });
  }

  /** SAV-006, ANN-005: ink that already is in the file; no undo step and no change event (it is saved, not an edit). */
  loadSavedStrokes(strokes: readonly InkStroke[]): void {
    if (strokes.length > 0) {
      this.strokesSignal.update((current) => [...current, ...strokes]);
    }
  }

  /** ANN-006: one undo step for all given strokes that are present; nothing to erase, no step. */
  eraseStrokes(strokes: readonly InkStroke[]): void {
    const present = new Set(this.strokesSignal().map((s) => s.id));
    const erased = strokes.filter((s) => present.has(s.id));
    if (erased.length > 0) {
      this.record({ kind: 'erase', strokes: erased });
    }
  }

  /**
   * ANN-014, ANN-045, ANN-051: takes `before` out and puts `after` in, as one undo step: what the eraser removed, or a text
   * or stamp before and after its move. What is not present is not removed; without anything to do there is no step.
   */
  changeAnnotations(before: AnnotationSet, after: AnnotationSet): void {
    const present = <T extends { readonly id: string }>(wanted: readonly T[], list: readonly T[]): T[] => {
      const ids = new Set(list.map((one) => one.id));
      return wanted.filter((one) => ids.has(one.id));
    };
    const gone = {
      strokes: present(before.strokes, this.strokesSignal()),
      texts: present(before.texts, this.textsSignal()),
      stamps: present(before.stamps, this.stampsSignal()),
    };
    const notes = gone.texts.length + gone.stamps.length + after.texts.length + after.stamps.length;
    if (notes + after.strokes.length === 0) {
      this.eraseStrokes(gone.strokes); // only ink goes: the erase step of ANN-005
      return;
    }
    const action: EditAction = { kind: 'edit', before: gone, after };
    this.edits.annotation.record({ ...action, do: () => this.applyEdit(action, 'redo'), undo: () => this.applyEdit(action, 'undo') });
  }

  textsOfPage(pageIndex: number): readonly TextNote[] {
    return this.textsByPage().get(pageIndex) ?? NO_TEXTS;
  }

  /** ANN-014, ANN-042: adds, changes or deletes one text as one undo step. */
  changeText(action: TextAction): void {
    this.edits.annotation.record({
      ...action,
      do: () => this.applyText(action, 'redo'),
      undo: () => this.applyText(action, 'undo'),
    });
  }

  /** SAV-018: texts that already are in the file; no undo step and no change event. */
  loadSavedTexts(texts: readonly TextNote[]): void {
    if (texts.length > 0) {
      this.textsSignal.update((current) => [...current, ...texts]);
    }
  }

  stampsOfPage(pageIndex: number): readonly StampNote[] {
    return this.stampsByPage().get(pageIndex) ?? NO_STAMPS;
  }

  /** ANN-014, ANN-032: places, changes or deletes one stamp as one undo step. */
  changeStamp(action: StampAction): void {
    this.edits.annotation.record({
      ...action,
      do: () => this.applyStamp(action, 'redo'),
      undo: () => this.applyStamp(action, 'undo'),
    });
  }

  /** SAV-018: stamps that already are in the file; no undo step and no change event. */
  loadSavedStamps(stamps: readonly StampNote[]): void {
    if (stamps.length > 0) {
      this.stampsSignal.update((current) => [...current, ...stamps]);
    }
  }

  undo(): void {
    this.edits.annotation.undo();
  }

  redo(): void {
    this.edits.annotation.redo();
  }

  strokeStarted(): void {
    this.emit('strokeStart');
  }

  strokeEnded(): void {
    this.emit('strokeEnd');
  }

  /** FIL-009: never throws; failures end in status 'error' with a code. */
  async load(bytes: Uint8Array): Promise<void> {
    this.statusSignal.set('loading');
    const opened = await this.renderer.open(bytes);
    if (!opened.ok) {
      this.fail(opened.error);
      return;
    }
    const handle = opened.value;
    const infos: PdfPageInfo[] = [];
    for (let i = 0; i < handle.pageCount; i++) {
      const info = await handle.getPageInfo(i);
      if (!info.ok) {
        await handle.destroy();
        this.fail('unknown');
        return;
      }
      infos.push(info.value);
    }
    this.handleSignal.set(handle);
    this.pageInfosSignal.set(infos);
    this.statusSignal.set('ready');
  }

  /** Adds a mark on a system (`core/marks`); false if it was rejected. One organization history step. */
  addMark(mark: NewMark): boolean {
    return this.apply(addMark(this.systemMarks(), mark, this.pageSystemCounts()));
  }

  /** MRK-023: a new target or pass for a jump; a rejected change leaves it as it is. */
  updateJump(id: number, patch: Parameters<typeof updateJump>[2]): boolean {
    return this.apply(updateJump(this.systemMarks(), id, patch, this.pageSystemCounts()));
  }

  /** MRK-032: the user text of a mark; an empty one removes it. */
  setMarkText(key: MarkKey, text: string): boolean {
    return this.apply(setMarkText(this.systemMarks(), key, text));
  }

  /** Removes one mark; nothing to remove, no step. */
  removeMark(key: MarkKey): void {
    this.apply(removeMark(this.systemMarks(), key));
  }

  /** ORG-040: whether the refine and delete tools work on this page. */
  refinable(pageIndex: number): boolean {
    const candidate = this.candidate();
    return refinablePage(pageIndex, this.detection.states(), candidate === null ? undefined : candidate.target, this.marksPending());
  }

  /**
   * ORG-036: saves a drawn rectangle as a system of the page, as one organization history step with the marks that move
   * down. False when the page cannot be edited or nothing of the rectangle is on it.
   */
  insertSystem(pageIndex: number, rect: Rect): boolean {
    const edit = this.editablePage(pageIndex);
    const inserted = edit && insertSystem(edit.page, edit.page.systems, rect);
    if (!inserted) {
      return false;
    }
    this.editSystems(edit, inserted.boxes, insertMarksOfSystem(this.systemMarks(), { pageIndex, system: inserted.system }));
    return true;
  }

  /** ORG-039, ANN-017, MRK-013: deletes a system with the marks on it, as one organization history step. */
  deleteSystem(deleted: SystemRef): boolean {
    const edit = this.editablePage(deleted.pageIndex);
    const boxes = edit && removeSystem(edit.page.systems, deleted.system);
    if (!boxes) {
      return false;
    }
    this.editSystems(edit, boxes, removeMarksOfSystem(this.systemMarks(), deleted));
    return true;
  }

  /**
   * DET-026: replaces the result of one page with that of its rerun, as one organization history step with the marks the page
   * rule removes (MRK-014: kept only with an unchanged system count). Older steps stay: they are reached through this one.
   * A failed rerun changes nothing and is reported as a rejected edit; false then.
   */
  applyPageRerun(pageIndex: number, after: PageResult): boolean {
    const before = this.detection.pageResult(pageIndex);
    if (before === null || after.state === 'failed') {
      this.reject();
      return false;
    }
    const countAfter = after.page?.systems.length ?? 0;
    // DET-038: the count of a skipped page was unknown, so the rerun changes none: its marks stay
    const countBefore = before.state === 'skipped' ? countAfter : (before.page?.systems.length ?? 0);
    // waiting V1 marks have no pages yet: they are migrated against whatever results there are
    const waiting = this.marksPending();
    const marks = this.systemMarks();
    const change = waiting ? NO_MARK_CHANGE : (markChange(marks, rerunPage(marks, pageIndex, countBefore, countAfter)) ?? NO_MARK_CHANGE);
    this.recordPageStep(pageIndex, before, after, change, countBefore !== countAfter);
    return true;
  }

  /** The result of a page that a tool may edit, with the systems it has now; a page without a result has none. */
  private editablePage(pageIndex: number): { readonly before: PageResult; readonly page: DetectedPage } | null {
    const before = this.refinable(pageIndex) ? this.detection.pageResult(pageIndex) : null;
    const info = this.pageInfos()[pageIndex];
    if (before === null || info === undefined) {
      return null;
    }
    return { before, page: before.page ?? { pageIndex, width: info.width, height: info.height, systems: [] } };
  }

  /** A failed or skipped page that was edited by hand counts as detected. */
  private editSystems({ before, page }: { before: PageResult; page: DetectedPage }, systems: readonly Rect[], marks: SystemMarks): void {
    const change = markChange(this.systemMarks(), marks) ?? NO_MARK_CHANGE;
    this.recordPageStep(page.pageIndex, before, { ...before, state: 'done', page: { ...page, systems }, edited: true }, change, true);
  }

  /** One organization history step that replaces the result of a page together with the marks that depend on it. */
  private recordPageStep(pageIndex: number, before: PageResult, after: PageResult, change: MarkChange, countChanged: boolean): void {
    // waiting V1 marks have no pages yet: they are migrated against whatever results there are
    const waiting = this.marksPending();
    const turn = (result: PageResult, direction: 'undo' | 'redo') => () => {
      // fixed before the systems change: marks migrated from V1 data must not be migrated again against the new ones
      const next = waiting ? null : applyMarkChange(this.systemMarks(), change, direction);
      this.detection.restorePage(pageIndex, result);
      if (next !== null) {
        this.replaceMarks(next);
      }
      this.emit('change');
    };
    this.edits.organization.record({
      change,
      pages: [...new Set([pageIndex, ...pagesOfChange(change)])],
      replaces: { pageIndex, countChanged },
      do: turn(after, 'redo'),
      undo: turn(before, 'undo'),
    });
  }

  /** DET-015: a rerun of all pages replaced the detection: a change to save. */
  detectionReplaced(): void {
    this.emit('change');
  }

  /** SAV-004: this tab as the JSON embedded in the PDF; `detection` only for the active run once it has ended (SAV-020). */
  buildMetadata(appVersion: string): EmbeddedMetadata {
    const override = this.ratioOverride();
    const pageBreak = this.pageBreak();
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      appVersion,
      pageCount: this.pageInfos().length,
      // the active run, also while a rerun is going on: the marks saved with it are read against these systems
      detection: this.activeRunComplete() && this.detectionSavable() ? { params: this.detection.params(), pages: this.metadataPages() } : null,
      marks: this.systemMarks(),
      aspectRatio: {
        ...(override.portrait === undefined ? {} : { portrait: override.portrait }),
        ...(override.landscape === undefined ? {} : { landscape: override.landscape }),
      },
      ...(pageBreak === 'off' ? {} : { pageBreak }),
    };
  }

  /** SAV-005, DET-023: restores marks, ratios and (when stored) the finished detection; no detection run is started. True when detection was restored. */
  hydrateFromMetadata(meta: EmbeddedMetadata, pendingV1Marks: V1Marks | null = null): boolean {
    this.marksSignal.set(meta.marks);
    this.pendingV1Signal.set(pendingV1Marks);
    this.ratioOverride.set({ ...meta.aspectRatio });
    this.pageBreak.set(meta.pageBreak ?? 'off');
    if (meta.detection !== null) {
      this.detection.reset(meta.pageCount);
      this.detection.params.set(meta.detection.params);
      for (const page of meta.detection.pages) {
        const { pageIndex, width, height, systems } = page;
        this.detection.finish(pageIndex, page.state, page.state === 'done' ? { pageIndex, width, height, systems: [...systems] } : null);
        this.detection.setOwnParams(pageIndex, page.params ?? null);
        this.detection.setEdited(pageIndex, page.edited ?? false);
      }
    }
    return meta.detection !== null;
  }

  /** Complete means every page of the file has a final state; before detection starts the state list is still empty. */
  private hasCompleteDetection(): boolean {
    return this.candidate() === null && this.activeRunComplete();
  }

  private activeRunComplete(): boolean {
    const count = this.pageInfos().length;
    return count > 0 && this.detection.states().length === count && isComplete(this.detection.states());
  }

  private metadataPages(): MetadataPage[] {
    const states = this.detection.states();
    const pages = this.detection.pages();
    const infos = this.pageInfos();
    return states.flatMap((state, i) => {
      if (state === 'pending' || state === 'running') {
        return [];
      }
      const page = pages[i] ?? null;
      const info = infos[i];
      const own = this.detection.ownParams(i);
      return [{
        pageIndex: i,
        width: page?.width ?? info?.width ?? 0,
        height: page?.height ?? info?.height ?? 0,
        state,
        systems: state === 'done' && page ? page.systems : [],
        ...(own === null ? {} : { params: own }),
        ...(this.detection.isEdited(i) ? { edited: true as const } : {}),
      }];
    });
  }

  /** Sets the marks and ends any wait for V1 marks: for accepted edits, and the page rules of a re-run (MRK-014), which are never "rejected". */
  replaceMarks(marks: SystemMarks): void {
    this.pendingV1Signal.set(null);
    this.marksSignal.set(marks);
  }

  clearRejected(): void {
    this.lastRejectedSignal.set(null);
  }

  /** NFR-020: frees what the renderer keeps of this document. */
  releaseRendered(): void {
    this.handleSignal()?.releaseRendered?.();
  }

  async dispose(): Promise<void> {
    const handle = this.handleSignal();
    this.handleSignal.set(null);
    this.strokesSignal.set(NO_STROKES);
    this.textsSignal.set(NO_TEXTS);
    this.stampsSignal.set(NO_STAMPS);
    this.edits.clear();
    this.detection.releaseComponentBoxes();
    this.changeSubject.complete();
    await handle?.destroy();
  }

  private record(action: UndoAction): void {
    this.edits.annotation.record({
      ...action,
      do: () => this.applyInk(action, 'redo'),
      undo: () => this.applyInk(action, 'undo'),
    });
  }

  private applyInk(action: UndoAction, direction: 'undo' | 'redo'): void {
    this.strokesSignal.update((strokes) => applyAction(strokes, action, direction));
    this.emit('change');
  }

  private applyText(action: TextAction, direction: 'undo' | 'redo'): void {
    this.textsSignal.update((texts) => applyTextAction(texts, action, direction));
    this.emit('change');
  }

  private applyStamp(action: StampAction, direction: 'undo' | 'redo'): void {
    this.stampsSignal.update((stamps) => applyTextAction(stamps, action, direction));
    this.emit('change');
  }

  private applyEdit(action: EditAction, direction: 'undo' | 'redo'): void {
    const next = applyEditAction({ strokes: this.strokesSignal(), texts: this.textsSignal(), stamps: this.stampsSignal() }, action, direction);
    this.strokesSignal.set(next.strokes);
    this.textsSignal.set(next.texts);
    this.stampsSignal.set(next.stamps);
    this.emit('change');
  }

  private emit(type: DocChange['type']): void {
    this.changeSubject.next({ type, t: this.now() });
  }

  /**
   * A null result (invalid edit), or any edit while V1 marks wait, leaves the marks unchanged and flags the rejection. An
   * edit that changes a mark is one organization history step; `reliesOn` names pages it needs besides those of its marks.
   */
  private apply(next: SystemMarks | null, reliesOn: readonly number[] = []): boolean {
    if (next === null || this.marksPending()) {
      this.reject();
      return false;
    }
    const change = markChange(this.systemMarks(), next);
    if (change !== null) {
      const turn = (direction: 'undo' | 'redo') => () => this.replaceMarks(applyMarkChange(this.systemMarks(), change, direction));
      const pages = [...new Set([...pagesOfChange(change), ...reliesOn])];
      this.edits.organization.record({ change, pages, do: turn('redo'), undo: turn('undo') });
    }
    return true;
  }

  /** Shows the error flash of a rejected action; also for what the viewer cannot do (MRK-050). */
  reject(): void {
    this.lastRejectedSignal.set({ seq: ++this.rejectedSeq });
  }

  private fail(code: DocumentErrorCode): void {
    this.errorCodeSignal.set(code);
    this.statusSignal.set('error');
  }
}
