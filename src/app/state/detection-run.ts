import { signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import type { DetectionLevelName } from '../../config/tunables';
import type { Bar, DetectedPage, PageState } from '../core';

/** DET-021: a bar of a page that is detected but not yet inside the usable prefix; junction is always -1. */
export type ProvisionalBar = Bar & { readonly provisional: true };

/** Runtime detection state of one document (DET-022: never persisted). Signals only; the work is done by `DetectionService`. */
export class DetectionRun {
  readonly level = signal<DetectionLevelName>(TUNABLES.detection.defaultLevel);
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
    this.level.set(other.level());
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
    this.priorityPage.set(null);
  }

  setState(pageIndex: number, state: PageState): void {
    this.states.update((list) => list.map((s, i) => (i === pageIndex ? state : s)));
  }

  /** Stores the result of a page together with its final state; `extracted` is the number of components found. */
  finish(pageIndex: number, state: 'done' | 'failed', page: DetectedPage | null, boxes: Float32Array | null = null, extracted = 0): void {
    this.boxes[pageIndex] = boxes;
    this.extractedCounts[pageIndex] = extracted;
    this.pages.update((list) => list.map((p, i) => (i === pageIndex ? page : p)));
    this.setState(pageIndex, state);
  }

  /** DET-034: null for a page without a detection result of this session (pending, failed, or restored from embedded data). */
  componentBoxes(pageIndex: number): Float32Array | null {
    return this.boxes[pageIndex] ?? null;
  }

  componentCount(pageIndex: number): number {
    return this.extractedCounts[pageIndex] ?? 0;
  }

  releaseComponentBoxes(): void {
    this.boxes = [];
    this.extractedCounts = [];
  }
}
