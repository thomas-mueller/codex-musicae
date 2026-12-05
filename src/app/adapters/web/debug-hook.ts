import type { DetectionParams } from '../../core/detection-params';
import type { InkStroke } from '../../core/annotation';
import type { Rect } from '../../core/geometry';

/** Development-only inspection point for the E2E resource check (NFR-004). Never installed in production builds. */
interface CacheProbe {
  readonly totalBytes: number;
  readonly budgetBytes: number;
}

/** What detection found on one page; null while the page has no result. */
interface DebugPageStats {
  readonly extracted: number;
  readonly kept: number;
  /** Width and height of the last kept box (the smallest pixel area) in page points, null without boxes. */
  readonly smallestKept: { readonly width: number; readonly height: number } | null;
  readonly systems: readonly { readonly width: number; readonly height: number }[];
}

/** One edit of the active document's ink, applied through its store (TST-003 property test). */
type DebugStrokeOp = { readonly op: 'add'; readonly stroke: InkStroke } | { readonly op: 'erase'; readonly id: string } | { readonly op: 'undo' } | { readonly op: 'redo' };

interface DebugHook {
  readonly cache: { readonly totalBytes: number; readonly budgetBytes: number };
  /** Renders page `pageIndex` of `pdf` at `scale` and returns the detection engine's rectangles (DET-004 E2E). */
  readonly detect?: (pdf: Uint8Array, pageIndex: number, scale: number) => Promise<readonly Rect[]>;
  /** Page indices of the active document in the order detection started them (DET-021 E2E). */
  readonly startedOrder?: () => readonly number[];
  /** Detection state of the active document: whether it is complete and which pages ran (SAV-012, DET-023 E2E). */
  readonly detectionState?: () => { readonly complete: boolean; readonly startedOrder: readonly number[] };
  /** Detected system count per page (null while pending) and the parameters of the adopted results (TST-002 corpus E2E). */
  readonly systemCounts?: () => { readonly params: DetectionParams | null; readonly counts: readonly (number | null)[] };
  /** The working raster of a page of the active document as a PNG data URL: what detection reads (measuring tools, DET-035). */
  readonly workingRaster?: (pageIndex: number) => Promise<string>;
  /** The page sizes of the active document in points. */
  readonly pageSizes?: () => readonly { readonly width: number; readonly height: number }[];
  /** Components and system sizes per page of the active document, sizes as fractions of the page (measuring tool, DET-032, DET-034). */
  readonly detectionStats?: () => readonly (DebugPageStats | null)[];
  /** Starts a re-run of all pages with `params` for the active document, as the detection tool does (TST-002 corpus E2E). */
  readonly redetect?: (params: DetectionParams) => void;
  /** Number of calls that reached the source renderer (pdf.js) since the page loaded (NFR-025 E2E). */
  readonly sourceRenders?: () => number;
  /** The part of `sourceRenders` that were regions beyond the working scale, not whole-page raster builds (NFR-025 profile). */
  readonly directRenders?: () => number;
  /** What the raster probe found and did (NFR-028): transparent and flat rasters seen, rebuilds made. */
  readonly rasterFaults?: () => { readonly lost: number; readonly flat: number; readonly retries: number; readonly fromScan: number };
  /** What is kept rendered of every open file: cached bitmaps and page rasters (NFR-020 E2E). */
  readonly renderedBytes?: () => readonly { readonly name: string; readonly active: boolean; readonly cacheBytes: number; readonly rasterBytes: number }[];
  /** The most scheduler tasks that ran at once per class since the page loaded (TST-025 load suite). */
  readonly schedulerPeak?: () => Readonly<Record<string, number>>;
  /** What the tile layers on screen show (TST-017 stress and tile specs); see `state/tile-probe`. */
  readonly tileLayers?: () => readonly unknown[];
  /** Scheduler tasks waiting and running, and the most that ever waited (TST-017). */
  readonly queueLoad?: () => { readonly queued: number; readonly running: number; readonly peakQueued: number };
  /** The strokes of the active document, in model order (TST-003 property test). */
  readonly strokes?: () => readonly InkStroke[];
  /** Applies ink edits to the active document through the store, in order (TST-003 property test). */
  readonly applyOps?: (ops: readonly DebugStrokeOp[]) => void;
  /** Number of strokes in the active document's model (ANN-005 E2E). */
  readonly strokeCount?: () => number;
}

export type DebugHost = { __cm?: DebugHook };

/** Exposes live, read-only cache numbers as `__cm.cache`. */
export function installDebugHook(host: DebugHost, cache: CacheProbe, extras: Partial<Omit<DebugHook, 'cache'>> = {}): void {
  host.__cm = {
    ...extras,
    cache: {
      get totalBytes() {
        return cache.totalBytes;
      },
      get budgetBytes() {
        return cache.budgetBytes;
      },
    },
  };
}
