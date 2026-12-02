/** Port DetectionEngine (first used in M10). Implementation: OpenCV.js in a worker. */
import { InjectionToken } from '@angular/core';
import type { ConnectedComponent } from '../core/system-selection';
import type { RawPicture } from './pdf-renderer';
import type { Result } from './result';

export type DetectionError = 'cancelled' | 'out-of-memory' | 'unknown';

/** The adaptive threshold of a detection run (DET-033). */
export interface ExtractionParams {
  readonly blockSize: number;
  readonly c: number;
  /**
   * NFR-025: size the gray image is reduced to before the threshold, by area averaging inside the engine (the same code in every browser,
   * unlike the canvas filters). Absent: the bitmap is used as it is.
   */
  readonly target?: { readonly width: number; readonly height: number };
}

/** The connected components of one bitmap and the size of that bitmap (needed to normalize them). */
export interface ComponentSet {
  readonly width: number;
  readonly height: number;
  readonly components: readonly ConnectedComponent[];
}

export interface DetectionEngine {
  /**
   * Binarizes `bitmap` with the adaptive mean threshold (ink = foreground) and returns the bounding rectangle (BITMAP PIXELS)
   * and pixel area of every 4-connected component, WITHOUT the background component. DET-004.
   * `image` is a bitmap or a picture's samples (DET-037); it is transferred to the worker, and a bitmap is closed there.
   * Every OpenCV object is freed in `finally`.
   */
  extractComponents(image: ImageBitmap | RawPicture, signal: AbortSignal, params: ExtractionParams): Promise<Result<ComponentSet, DetectionError>>;
}

export const DETECTION_ENGINE = new InjectionToken<DetectionEngine>('DetectionEngine');
