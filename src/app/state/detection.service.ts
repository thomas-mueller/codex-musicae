import { effect, inject, Injectable, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import {
  adaptiveBlockSizeFor, componentBoxCap, componentBoxRects, fitScaleToPixelCap, inPagePixels, mayHaveScan, scanPixelsPlan, nextPageToProcess, pickNext, renderScaleFor, rerunPage, retainComponentBoxes,
  rerunParams, sameDetectionParams, scanRender, selectionParamsFor, selectSystems,
} from '../core';
import type { DetectedPage, DetectionParams, PageImageWidths, PageScan, Rect, RerunScope, SchedulerContext } from '../core';
import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DETECTION_ENGINE } from '../ports/detection-engine';
import type { ExtractionParams } from '../ports/detection-engine';
import type { PdfDocumentHandle, PdfPageInfo } from '../ports/pdf-renderer';
import { ok } from '../ports/result';
import { CLOCK } from './clock';
import { DetectionRun } from './detection-run';
import type { DocumentStore } from './document.store';
import { ResourceGovernor } from './resource-governor';
import { Scheduler } from './scheduler';
import { UiStore } from './ui.store';

type PageOutcome =
  | { readonly kind: 'done'; readonly page: DetectedPage; readonly boxes: Float32Array; readonly extracted: number }
  | { readonly kind: 'failed' } | { readonly kind: 'cancelled' };

/**
 * DET-001, DET-002, DET-003, DET-012, DET-018, DET-020: detects the systems of every page in the background, one page
 * at a time, as scheduler tasks of class 'detection'. Only rectangles are kept (DET-022: runtime memory only).
 */
@Injectable({ providedIn: 'root' })
export class DetectionService {
  private readonly scheduler = inject(Scheduler);
  private readonly engine = inject(DETECTION_ENGINE);
  private readonly governor = inject(ResourceGovernor);
  private readonly lifecycle = inject(APP_LIFECYCLE);
  private readonly clock = inject(CLOCK);
  private readonly ui = inject(UiStore);
  private readonly runs = new Map<DocumentStore, AbortController>();
  private readonly candidates = new Map<DocumentStore, AbortController>();
  private readonly finished = signal<DocumentStore | null>(null);
  /** ORG-064: the file whose detection of all pages has just run through, for as long as that is confirmed. */
  readonly justFinished = this.finished.asReadonly();
  private endConfirmation: (() => void) | null = null;
  private context!: SchedulerContext;
  private governorPaused = false;
  private contextWaiters: Array<() => void> = [];

  constructor() {
    // DET-017: the scheduler re-evaluates its queue whenever the context changes, so a paused detection resumes without polling.
    // The first call is synchronous: an effect would run too late and let the first page start in the idle default context.
    this.syncContext();
    effect(() => this.syncContext());
  }

  /** DET-001: starts automatically for a ready document (embedded data arrives in M15, until then always). */
  start(doc: DocumentStore): void {
    this.stop(doc);
    doc.detection.reset(doc.pageInfos().length);
    // DET-032: a new file, and one whose embedded data was discarded (SAV-005), is detected with the defaults.
    doc.detection.params.set(TUNABLES.detection.defaultParams);
    const controller = new AbortController();
    this.runs.set(doc, controller);
    void this.drive(doc, doc.detection, controller.signal).then(() => {
      if (!controller.signal.aborted) {
        this.confirm(doc);
      }
    });
  }

  /** Aborts the run of a document (tab closed), including a re-run in progress. */
  stop(doc: DocumentStore): void {
    this.runs.get(doc)?.abort();
    this.runs.delete(doc);
    this.cancelCandidate(doc);
  }

  /**
   * DET-038: cancels the detection that is running. A rerun is dropped and the results before it stay. The first detection
   * keeps its finished pages and leaves the others skipped.
   */
  cancel(doc: DocumentStore): void {
    if (doc.detectionComplete()) {
      return;
    }
    if (doc.candidate() !== null) {
      this.cancelCandidate(doc);
      return;
    }
    this.runs.get(doc)?.abort();
    this.runs.delete(doc);
    doc.detection.skipUnfinished();
  }

  /**
   * DET-025: the choice of the detection tool: a rerun of all pages or of `pageIndex`, with the change made in the popup and
   * not yet run, else with the values that produced what is there. Starting it takes the change. Nothing happens while a run
   * is going on.
   */
  rerun(doc: DocumentStore, scope: RerunScope, pageIndex: number): void {
    if (!doc.detectionFinished()) {
      return;
    }
    const params = rerunParams(doc.paramsEdit()?.params ?? null, doc.detection.params(), doc.detection.ownParams(pageIndex), scope);
    doc.paramsEdit.set(null);
    if (scope === 'all') {
      this.redetect(doc, params);
    } else {
      this.rerunPage(doc, pageIndex, params);
    }
  }

  /**
   * DET-015: re-runs detection of every page with `params` as a candidate in the background. The active run stays displayed
   * and usable; when the candidate completes its results are swapped in, and each page keeps its marks only with an
   * unchanged system count (MRK-014). A newer request supersedes an older candidate.
   */
  redetect(doc: DocumentStore, params: DetectionParams): void {
    this.cancelCandidate(doc);
    const candidate = new DetectionRun();
    candidate.reset(doc.pageInfos().length);
    candidate.params.set(params);
    this.startCandidate(doc, candidate, () => {
      this.swap(doc, candidate);
      this.confirm(doc);
    });
  }

  /**
   * DET-026: re-runs detection of one finished page with `params`, as a candidate for that page alone; the old results stay
   * until it completes. One undoable step replaces the page's systems.
   */
  rerunPage(doc: DocumentStore, pageIndex: number, params: DetectionParams): void {
    if (!doc.detectionFinished() || doc.detection.pageResult(pageIndex) === null) {
      return;
    }
    const candidate = new DetectionRun();
    candidate.seedForPage(doc.detection, pageIndex);
    candidate.params.set(params);
    this.startCandidate(doc, candidate, () => this.applyPage(doc, candidate, pageIndex));
  }

  private startCandidate(doc: DocumentStore, candidate: DetectionRun, apply: () => void): void {
    const controller = new AbortController();
    this.candidates.set(doc, controller);
    doc.candidate.set(candidate);
    void this.drive(doc, candidate, controller.signal).then(() => {
      if (!controller.signal.aborted && doc.candidate() === candidate) {
        apply();
        this.candidates.delete(doc);
        doc.candidate.set(null);
      }
    });
  }

  private confirm(doc: DocumentStore): void {
    this.endConfirmation?.();
    this.finished.set(doc);
    this.endConfirmation = this.clock.schedule(TUNABLES.detection.doneConfirmationMs, () => this.finished.set(null));
  }

  private applyPage(doc: DocumentStore, candidate: DetectionRun, pageIndex: number): void {
    const result = candidate.pageResult(pageIndex);
    if (result === null) {
      return;
    }
    const params = candidate.params();
    // SAV-019: a page keeps a set of its own only where it differs from the file's
    const own = sameDetectionParams(params, doc.detection.params()) ? null : params;
    if (doc.applyPageRerun(pageIndex, { ...result, params: own }) && doc.shown) {
      // the systems of the page changed, so a selection or a chosen end may now name another place
      this.ui.deselect();
      this.ui.cancelPicking();
    }
  }

  /** The candidate is dropped; the active run is untouched. */
  cancelCandidate(doc: DocumentStore): void {
    this.candidates.get(doc)?.abort();
    this.candidates.delete(doc);
    doc.candidate.set(null);
  }

  /**
   * The pages whose system count the re-run changed (failed pages count 0). A page the active run had not finished is left
   * out, its old count being unknown.
   */
  private changedPages(active: DetectionRun, candidate: DetectionRun): { pageIndex: number; before: number; after: number }[] {
    const count = (run: DetectionRun, i: number): number => run.pages()[i]?.systems.length ?? 0;
    return active.states().flatMap((state, i) => {
      const change = { pageIndex: i, before: count(active, i), after: count(candidate, i) };
      return (state === 'done' || state === 'failed') && change.before !== change.after ? [change] : [];
    });
  }

  private swap(doc: DocumentStore, candidate: DetectionRun): void {
    const changed = this.changedPages(doc.detection, candidate);
    // waiting V1 marks have no pages yet: they are migrated against whatever run completes
    if (!doc.marksPending()) {
      // MRK-014: a page keeps its marks only with an unchanged system count
      doc.replaceMarks(changed.reduce((marks, page) => rerunPage(marks, page.pageIndex, page.before, page.after), doc.systemMarks()));
    }
    // ANN-062: no history step survives a re-run that changed the systems it relies on
    doc.edits.invalidatePages(new Set(changed.map((page) => page.pageIndex)));
    doc.detection.adopt(candidate);
    doc.detectionReplaced();
  }

  /**
   * ORG-037: the component boxes of a page. A page that has none (restored from the embedded data, or failed) is extracted
   * for them alone, with the parameters that produced it: its systems and state stay. Empty when nothing can be extracted.
   */
  async componentBoxesFor(doc: DocumentStore, pageIndex: number): Promise<Rect[]> {
    const stored = doc.detection.componentBoxes(pageIndex);
    if (stored !== null) {
      return componentBoxRects(stored);
    }
    const run = new DetectionRun();
    run.reset(doc.pageInfos().length);
    run.params.set(doc.detection.paramsOfPage(pageIndex));
    for (;;) {
      await this.untilRunnable();
      const result = await this.scheduler.submit('detection', (signal) => this.processPage(doc, run, pageIndex, signal).catch(() => ({ kind: 'failed' as const })));
      if (!doc.shown) {
        doc.releaseRendered(); // NFR-020
      }
      if (result.ok && result.value.kind !== 'cancelled') {
        if (result.value.kind === 'failed') {
          return [];
        }
        doc.detection.setComponentBoxes(pageIndex, result.value.boxes, result.value.extracted);
        return componentBoxRects(result.value.boxes);
      }
      await this.retryDelay();
    }
  }

  /** DET-021: the viewer shows a pending page; it is processed next. */
  prioritize(doc: DocumentStore, pageIndex: number): void {
    if (doc.detection.states()[pageIndex] === 'pending') {
      doc.detection.priorityPage.set(pageIndex);
    }
  }

  private syncContext(): void {
    this.context = {
      userActive: this.lifecycle.userActive(),
      // the context is the whole scheduler's: `hidden` says what is true, and only detection may go on while hidden
      hidden: !this.lifecycle.visible(),
      detectionWhenHidden: !this.lifecycle.pausesWhenHidden,
      batterySaver: TUNABLES.detection.pauseOnBatterySaver ? this.lifecycle.batterySaver() : null,
      strokeInProgress: this.ui.strokeInProgress(),
    };
    // NFR-010: at the heaviest memory pressure detection pauses until the governor level drops. Read here, so the effect tracks it.
    this.governorPaused = this.governor.level() >= TUNABLES.resources.governorMaxLevel;
    this.scheduler.setContext(this.context);
    const waiters = this.contextWaiters;
    this.contextWaiters = [];
    for (const wake of waiters) {
      wake();
    }
  }

  /** Detection may run in the current context (same rule the scheduler applies). */
  private canRun(): boolean {
    return !this.governorPaused && pickNext([{ id: 'detection', cls: 'detection', seq: 0 }], this.context) !== null;
  }

  private async drive(doc: DocumentStore, run: DetectionRun, runSignal: AbortSignal): Promise<void> {
    while (!runSignal.aborted && run.states().includes('pending')) {
      // While paused (user active, hidden, battery saver) nothing is queued; a context change wakes the run (no polling).
      if (!this.canRun()) {
        await this.untilRunnable();
        continue;
      }
      const result = await this.scheduler.submit('detection', (taskSignal) => this.step(doc, run, AbortSignal.any([taskSignal, runSignal])));
      if (!doc.shown) {
        doc.releaseRendered(); // NFR-020: detection goes on in an inactive file but keeps nothing rendered of it
      }
      if (!result.ok) {
        // Cancelled by a visible render (or dropped): give the foreground work room instead of resubmitting in a tight loop.
        await this.retryDelay();
      }
    }
  }

  /** Resolves at once when detection may run, else at the next change of the context. */
  private untilRunnable(): Promise<void> {
    return this.canRun() ? Promise.resolve() : new Promise<void>((resolve) => this.contextWaiters.push(resolve));
  }

  private retryDelay(): Promise<void> {
    return new Promise<void>((resolve) => this.clock.schedule(TUNABLES.detection.cancelRetryDelayMs, resolve));
  }

  /** One scheduler task: picks its page when it starts, so a later `prioritize` still wins. */
  private async step(doc: DocumentStore, run: DetectionRun, signal: AbortSignal): Promise<void> {
    if (!this.canRun()) {
      return; // the level rose after this task was queued: leave the page pending, `drive` waits for the next context change
    }
    const pageIndex = nextPageToProcess(run.states(), run.priorityPage());
    if (pageIndex === null) {
      return;
    }
    if (run.priorityPage() === pageIndex) {
      run.priorityPage.set(null);
    }
    run.startedOrder.push(pageIndex);
    run.setState(pageIndex, 'running');
    let outcome: PageOutcome;
    try {
      outcome = await this.processPage(doc, run, pageIndex, signal);
    } catch {
      outcome = { kind: 'failed' };
    }
    if (run.states()[pageIndex] !== 'running') {
      return; // DET-038: cancelled while the page was being processed (the worker cannot be interrupted): its result is dropped
    }
    if (outcome.kind === 'done') {
      run.finish(pageIndex, 'done', outcome.page, outcome.boxes, outcome.extracted);
    } else if (outcome.kind === 'failed') {
      run.finish(pageIndex, 'failed', null);
    } else {
      run.setState(pageIndex, 'pending');
    }
  }

  /** DET-003, DET-018: render at the run's resolution, retry once smaller on out-of-memory/unknown, then give up on the page. */
  private async processPage(doc: DocumentStore, run: DetectionRun, pageIndex: number, signal: AbortSignal): Promise<PageOutcome> {
    const handle = doc.handle();
    const info = doc.pageInfos()[pageIndex];
    if (!handle || !info) {
      return { kind: 'failed' };
    }
    const params = run.params();
    const wanted = renderScaleFor(params.dpi, TUNABLES.detection.pointsPerInch) * this.governor.renderScaleFactor();
    // DET-033: the block follows the requested resolution, also when the pixel cap or a retry renders smaller (as in V1).
    const blockSize = adaptiveBlockSizeFor(params.dpi, TUNABLES.detection.adaptiveBlockReference, TUNABLES.detection.adaptiveBlockSizeMin);
    let scale = fitScaleToPixelCap(info.width, info.height, wanted, TUNABLES.resources.maxCanvasPixels);
    for (let attempt = 0; attempt < 2; attempt++) {
      // DET-036: only a first attempt at full resolution; under memory pressure and on a retry the page is reduced as ever
      const original = attempt === 0 && this.governor.renderScaleFactor() === 1 ? await this.extractOriginal(handle, info, params.dpi, scale, doc.pageImageWidths?.[pageIndex] ?? null, signal) : null;
      const set = original ?? (await this.extract(handle, info, scale, { blockSize, c: TUNABLES.detection.adaptiveC }, signal));
      if (set.ok) {
        const { components, width, height } = set.value;
        const bitmap = { width, height };
        const size = { width: info.width, height: info.height };
        const systems = selectSystems(components, bitmap, size, selectionParamsFor(params, TUNABLES.detection.fullWidthSystemRatio));
        const { componentBoxesMaxPerPage, componentBoxesMaxPerDocument } = TUNABLES.resources;
        const cap = componentBoxCap(run.states().length, componentBoxesMaxPerPage, componentBoxesMaxPerDocument);
        const boxes = retainComponentBoxes(components, bitmap, size, cap);
        return { kind: 'done', page: { pageIndex, ...size, systems }, boxes, extracted: components.length };
      }
      if (set.error === 'cancelled') {
        return { kind: 'cancelled' };
      }
      if (set.error === 'out-of-memory') {
        this.governor.reportFailure();
      }
      scale *= TUNABLES.detection.retryScaleFactor;
    }
    return { kind: 'failed' };
  }

  /**
   * DET-036, DET-037: a page that is nothing but its scan is detected from the scan's pixels as pdf.js decodes them: as they
   * are close to the resolution in use, else reduced once inside the engine. A page that shows more than a scan close to that resolution is
   * rendered so that each of the scan's pixels is one pixel. Null where neither applies, also when the page cannot be read.
   */
  private async extractOriginal(handle: PdfDocumentHandle, info: PdfPageInfo, dpi: number, scale: number, widths: PageImageWidths, signal: AbortSignal) {
    const { originalResolution, pointsPerInch, adaptiveBlockReference, adaptiveBlockSizeMin, adaptiveC } = TUNABLES.detection;
    const { maxCanvasPixels } = TUNABLES.resources;
    // finding the scan makes pdf.js decode the page's pictures, so it is only done where one of them can qualify
    if (!mayHaveScan(widths, info, dpi, originalResolution, pointsPerInch)) {
      return null;
    }
    const page = { width: info.width, height: info.height };
    const planFor = (scan: PageScan) => scanPixelsPlan(scan, page, dpi, scale, originalResolution, maxCanvasPixels, pointsPerInch);
    const found = await handle.scanImage?.(info.pageIndex, (scan) => planFor(scan) !== null, signal);
    if (!found?.ok || found.value === null) {
      return null;
    }
    const { scan, pixels } = found.value;
    // what counts is the resolution of the samples there are
    const pixelsPlan = pixels && planFor({ ...scan, widthPx: pixels.width, heightPx: pixels.height });
    if (pixels && pixelsPlan) {
      // DET-033: the block follows the resolution that is detected
      const blockSize = adaptiveBlockSizeFor(pixelsPlan.target ? dpi : pixelsPlan.dpi, adaptiveBlockReference, adaptiveBlockSizeMin);
      const target = pixelsPlan.target ? { target: pixelsPlan.target } : {};
      const set = await this.engine.extractComponents(pixels, signal, { blockSize, c: adaptiveC, ...target });
      return set.ok ? ok(inPagePixels(set.value.components, pixelsPlan, page)) : set;
    }
    const render = scanRender(scan, page, dpi, originalResolution, maxCanvasPixels, pointsPerInch);
    if (render === null) {
      return null;
    }
    const request = { pageIndex: info.pageIndex, region: render.region, scale: render.scaleX, scaleY: render.scaleY, fromSource: true };
    const bitmap = await handle.renderRegion(request, signal);
    if (!bitmap.ok) {
      return bitmap;
    }
    // DET-033: the block follows the resolution the page really has
    const blockSize = adaptiveBlockSizeFor(render.dpi, adaptiveBlockReference, adaptiveBlockSizeMin);
    const set = await this.engine.extractComponents(bitmap.value, signal, { blockSize, c: adaptiveC });
    return set.ok ? ok(inPagePixels(set.value.components, render, page)) : set;
  }

  private async extract(handle: PdfDocumentHandle, info: PdfPageInfo, scale: number, params: ExtractionParams, signal: AbortSignal) {
    // NFR-025: from the working raster, reduced to the run's size inside the engine: the same pixels in every browser.
    const raster = await handle.renderWorkingRaster?.(info.pageIndex, signal);
    if (raster?.ok) {
      if (raster.value.scale >= scale) {
        const target = { width: Math.max(1, Math.round(info.width * scale)), height: Math.max(1, Math.round(info.height * scale)) };
        return this.engine.extractComponents(raster.value.bitmap, signal, { ...params, target });
      }
      raster.value.bitmap.close();
    } else if (raster && raster.error === 'cancelled') {
      return raster;
    }
    const region = { x: 0, y: 0, width: info.width, height: info.height };
    const bitmap = await handle.renderRegion({ pageIndex: info.pageIndex, region, scale }, signal);
    if (!bitmap.ok) {
      return bitmap;
    }
    // DET-020: the engine takes the bitmap and closes it; nothing here keeps it.
    return this.engine.extractComponents(bitmap.value, signal, params);
  }
}
