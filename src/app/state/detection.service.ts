import { effect, inject, Injectable } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import type { DetectionLevelName } from '../../config/tunables';
import {
  adaptiveBlockSizeFor, componentBoxCap, fitScaleToPixelCap, nextPageToProcess, pickNext, renderScaleFor, rerunPage, retainComponentBoxes,
  selectionParamsFor, selectSystems,
} from '../core';
import type { DetectedPage, DetectionParams, SchedulerContext } from '../core';
import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DETECTION_ENGINE } from '../ports/detection-engine';
import type { ExtractionParams } from '../ports/detection-engine';
import type { PdfDocumentHandle, PdfPageInfo } from '../ports/pdf-renderer';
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
    const controller = new AbortController();
    this.runs.set(doc, controller);
    void this.drive(doc, doc.detection, controller.signal);
  }

  /** Aborts the run of a document (tab closed), including a re-run in progress. */
  stop(doc: DocumentStore): void {
    this.runs.get(doc)?.abort();
    this.runs.delete(doc);
    this.cancelCandidate(doc);
  }

  /**
   * DET-014, DET-015: re-runs detection at `level` as a candidate in the background. The active run stays displayed and
   * usable; when the candidate completes its results are swapped in, and each page keeps its marks only with an unchanged
   * system count (MRK-014). A newer request supersedes an older candidate; asking for the active level drops a pending candidate.
   */
  redetect(doc: DocumentStore, level: DetectionLevelName): void {
    this.cancelCandidate(doc);
    if (level === doc.detection.level()) {
      return;
    }
    const candidate = new DetectionRun();
    candidate.reset(doc.pageInfos().length);
    candidate.level.set(level);
    const controller = new AbortController();
    this.candidates.set(doc, controller);
    doc.candidate.set(candidate);
    void this.drive(doc, candidate, controller.signal).then(() => {
      if (!controller.signal.aborted && doc.candidate() === candidate) {
        this.swap(doc, candidate);
      }
    });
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
    // ANN-015: no history step survives a re-run that changed the systems it relies on
    doc.edits.invalidatePages(new Set(changed.map((page) => page.pageIndex)));
    doc.detection.adopt(candidate);
    this.candidates.delete(doc);
    doc.candidate.set(null);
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
      hidden: TUNABLES.detection.pauseWhenHidden ? !this.lifecycle.visible() : false,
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
        await new Promise<void>((resolve) => this.contextWaiters.push(resolve));
        continue;
      }
      const result = await this.scheduler.submit('detection', (taskSignal) => this.step(doc, run, AbortSignal.any([taskSignal, runSignal])));
      if (!doc.shown) {
        doc.releaseRendered(); // NFR-020: detection goes on in an inactive file but keeps nothing rendered of it
      }
      if (!result.ok) {
        // Cancelled by a visible render (or dropped): give the foreground work room instead of resubmitting in a tight loop.
        await new Promise<void>((resolve) => this.clock.schedule(TUNABLES.detection.cancelRetryDelayMs, resolve));
      }
    }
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
    if (outcome.kind === 'done') {
      run.finish(pageIndex, 'done', outcome.page, outcome.boxes, outcome.extracted);
    } else if (outcome.kind === 'failed') {
      run.finish(pageIndex, 'failed', null);
    } else {
      run.setState(pageIndex, 'pending');
    }
  }

  /** DET-031: the parameters of a level; the limits that V1 did not have keep their defaults. */
  private paramsOf(levelName: DetectionLevelName): DetectionParams {
    const level = TUNABLES.detection.levels[levelName];
    return { ...TUNABLES.detection.defaultParams, minSystemWidth: level.minSystemWidthRatio, dpi: level.dpi };
  }

  /** DET-003, DET-018: render at the level's scale, retry once smaller on out-of-memory/unknown, then give up on the page. */
  private async processPage(doc: DocumentStore, run: DetectionRun, pageIndex: number, signal: AbortSignal): Promise<PageOutcome> {
    const handle = doc.handle();
    const info = doc.pageInfos()[pageIndex];
    if (!handle || !info) {
      return { kind: 'failed' };
    }
    const level = TUNABLES.detection.levels[run.level()];
    const params = this.paramsOf(run.level());
    const wanted = renderScaleFor(params.dpi, TUNABLES.detection.pointsPerInch) * this.governor.renderScaleFactor();
    // DET-033: the block follows the requested resolution, also when the pixel cap or a retry renders smaller (as in V1).
    const blockSize = adaptiveBlockSizeFor(params.dpi, TUNABLES.detection.adaptiveBlockReference, TUNABLES.detection.adaptiveBlockSizeMin);
    let scale = fitScaleToPixelCap(info.width, info.height, wanted, TUNABLES.resources.maxCanvasPixels);
    for (let attempt = 0; attempt < 2; attempt++) {
      const set = await this.extract(handle, info, scale, { blockSize, c: level.adaptiveC }, signal);
      if (set.ok) {
        const { components, width, height } = set.value;
        const bitmap = { width, height };
        const size = { width: info.width, height: info.height };
        const systems = selectSystems(components, bitmap, size, selectionParamsFor(params, level.fullWidthSystemRatio));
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

  private async extract(handle: PdfDocumentHandle, info: PdfPageInfo, scale: number, params: ExtractionParams, signal: AbortSignal) {
    // NFR-025: from the working raster, reduced to the level's size inside the engine: the same pixels in every browser.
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
