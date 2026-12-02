import { computed, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import type { Bar, DetectedPage, DetectionParams, PageState } from '../core';

/** DET-021: a bar of a page that is detected but not yet inside the usable prefix; junction is always -1. */
export type ProvisionalBar = Bar & { readonly provisional: true };

/** Everything a run knows about one finished page: what an undo of a page rerun brings back (DET-026). */
export interface PageResult {
  readonly state: 'done' | 'failed' | 'skipped';
  readonly page: DetectedPage | null;
  readonly boxes: Float32Array | null;
  readonly extracted: number;
  /** SAV-019: the page's own parameters; null: the run's set. */
  readonly params: DetectionParams | null;
  /** ORG-041: the systems of the page were edited by hand. Absent: they are as detected. */
  readonly edited?: boolean;
}

/** Runtime detection state of one document (DET-022: never persisted here). Signals only; the work is done by `DetectionService`. */
export class DetectionRun {
  /** The parameters this run detects with; of the active run, the file's set (SAV-019). */
  readonly params = signal<DetectionParams>(TUNABLES.detection.defaultParams);
  /** The own parameters of the pages that a single-page rerun detected with other values than the file's; else null. */
  private readonly ownParamsSignal = signal<readonly (DetectionParams | null)[]>([]);
  /** ORG-041: per page, whether its systems were edited by hand. */
  private readonly editedSignal = signal<readonly boolean[]>([]);
  readonly hasEditedPages = computed(() => this.editedSignal().some(Boolean));
  /** DET-026: the one page this run is for, or null for a run over every page. */
  target: number | null = null;
  readonly states = signal<readonly PageState[]>([]);
  readonly pages = signal<readonly (DetectedPage | null)[]>([]);
  /** The page the viewer wants next (DET-021); consumed when a page task starts. */
  readonly priorityPage = signal<number | null>(null);

  /** Page indices in the order processing started them; read by the dev-only debug hook (DET-021 E2E). */
  startedOrder: number[] = [];
  /** DET-034: the packed component boxes per page and how many components were found; outside signals, nothing displays them. */
  private boxes: (Float32Array | null)[] = [];
  private extractedCounts: number[] = [];

  /** DET-015: takes over the results of a completed candidate run; `startedOrder` stays that of the first run (debug hook). */
  adopt(other: DetectionRun): void {
    this.params.set(other.params());
    this.ownParamsSignal.set(other.ownParamsSignal());
    this.editedSignal.set(other.editedSignal());
    this.states.set(other.states());
    this.pages.set(other.pages());
    this.priorityPage.set(null);
    this.boxes = other.boxes;
    this.extractedCounts = other.extractedCounts;
    other.releaseComponentBoxes();
  }

  reset(pageCount: number): void {
    this.startedOrder = [];
    this.releaseComponentBoxes();
    this.states.set(Array.from({ length: pageCount }, () => 'pending' as const));
    this.pages.set(Array.from({ length: pageCount }, () => null));
    this.ownParamsSignal.set([]);
    this.editedSignal.set([]);
    this.target = null;
    this.priorityPage.set(null);
  }

  /** A run for page `pageIndex` alone: every other page counts as finished, with the results of `active`. */
  seedForPage(active: DetectionRun, pageIndex: number): void {
    this.reset(active.states().length);
    this.target = pageIndex;
    this.states.set(active.states().map((state, i) => (i === pageIndex ? 'pending' : state)));
    this.pages.set(active.pages().map((page, i) => (i === pageIndex ? null : page)));
  }

  setState(pageIndex: number, state: PageState): void {
    this.states.update((list) => list.map((s, i) => (i === pageIndex ? state : s)));
  }

  /** DET-038: a cancelled detection ends here: the pages it has not finished stay without a result. */
  skipUnfinished(): void {
    this.priorityPage.set(null);
    this.states.update((list) => list.map((state) => (state === 'pending' || state === 'running' ? 'skipped' : state)));
  }

  /** Stores the result of a page together with its final state; `extracted` is the number of components found. */
  finish(pageIndex: number, state: PageResult['state'], page: DetectedPage | null, boxes: Float32Array | null = null, extracted = 0): void {
    this.boxes[pageIndex] = boxes;
    this.extractedCounts[pageIndex] = extracted;
    this.pages.update((list) => list.map((p, i) => (i === pageIndex ? page : p)));
    this.setState(pageIndex, state);
  }

  /** DET-034: null for a page without a detection result of this session (pending, failed, or restored from embedded data). */
  componentBoxes(pageIndex: number): Float32Array | null {
    return this.boxes[pageIndex] ?? null;
  }

  /** DET-034: boxes extracted later for a page that had none (hint mode); its state and systems stay. */
  setComponentBoxes(pageIndex: number, boxes: Float32Array, extracted: number): void {
    this.boxes[pageIndex] = boxes;
    this.extractedCounts[pageIndex] = extracted;
  }

  /** SAV-019: the own parameters of a page, or null when the file's set produced it. */
  ownParams(pageIndex: number): DetectionParams | null {
    return this.ownParamsSignal()[pageIndex] ?? null;
  }

  setOwnParams(pageIndex: number, params: DetectionParams | null): void {
    this.ownParamsSignal.update((list) => Object.assign([...list], { [pageIndex]: params }));
  }

  /** DET-030: the parameters that produced a page: its own, else the file's. */
  paramsOfPage(pageIndex: number): DetectionParams {
    return this.ownParams(pageIndex) ?? this.params();
  }

  isEdited(pageIndex: number): boolean {
    return this.editedSignal()[pageIndex] ?? false;
  }

  setEdited(pageIndex: number, edited: boolean): void {
    this.editedSignal.update((list) => Object.assign([...list], { [pageIndex]: edited }));
  }

  /** The result of a finished page, or null while it has none. */
  pageResult(pageIndex: number): PageResult | null {
    const state = this.states()[pageIndex];
    return state !== undefined && state !== 'pending' && state !== 'running'
      ? {
          state,
          page: this.pages()[pageIndex] ?? null,
          boxes: this.componentBoxes(pageIndex),
          extracted: this.componentCount(pageIndex),
          params: this.ownParams(pageIndex),
          ...(this.isEdited(pageIndex) ? { edited: true } : {}),
        }
      : null;
  }

  /** Replaces the result of one page (a page rerun and its undo). */
  restorePage(pageIndex: number, result: PageResult): void {
    this.finish(pageIndex, result.state, result.page, result.boxes, result.extracted);
    this.setOwnParams(pageIndex, result.params);
    this.setEdited(pageIndex, result.edited ?? false);
  }

  componentCount(pageIndex: number): number {
    return this.extractedCounts[pageIndex] ?? 0;
  }

  releaseComponentBoxes(): void {
    this.boxes = [];
    this.extractedCounts = [];
  }
}
