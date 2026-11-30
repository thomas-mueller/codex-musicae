import * as Comlink from 'comlink';

import { TUNABLES } from '../../../config/tunables';
import type { ComponentSet, DetectionError, ExtractionParams } from '../../ports/detection-engine';
import { err, ok } from '../../ports/result';
import type { RawPicture } from '../../ports/pdf-renderer';
import type { PagePixels, RasterLayout } from '../../ports/picture-rasterizer';
import type { Result } from '../../ports/result';
import type { DetectionWorkerApi } from '../opencv/detection-worker-api';
import { extractComponentsWith } from '../opencv/extract-components';
import { extractPictureComponentsWith, rasterizePictureWith } from '../opencv/picture-pixels';
import type { CvPictureLike } from '../opencv/picture-pixels';
import { mapDetectionError } from '../opencv/map-error';

let cvPromise: Promise<CvPictureLike> | null = null;
const cancelled = new Set<number>();

/** NFR-012: OpenCV.js is fetched from our own assets on first use. A module worker has no importScripts, so the UMD wrapper is evaluated directly. */
function loadCv(): Promise<CvPictureLike> {
  cvPromise ??= (async () => {
    const response = await fetch(new URL(TUNABLES.detection.opencvAssetPath, self.location.href));
    if (!response.ok) throw new Error(`opencv asset ${response.status}`);
    const code = await response.text();
    const module: { exports: unknown } = { exports: {} };
    new Function('module', 'exports', 'define', code)(module, module.exports, undefined);
    return (await module.exports) as CvPictureLike;
  })();
  cvPromise.catch(() => (cvPromise = null)); // a failed load is retried on the next page
  return cvPromise;
}

function toImageData(bitmap: ImageBitmap): ImageData {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  try {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new RangeError('no 2d context');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** One task with OpenCV loaded: cancellation before and after it, errors as typed results. */
async function runTask<T>(taskId: number, task: (cv: CvPictureLike) => T): Promise<Result<T, DetectionError>> {
  try {
    const cv = await loadCv();
    if (cancelled.has(taskId)) return err('cancelled');
    const value = task(cv);
    return cancelled.has(taskId) ? err('cancelled') : ok(value);
  } catch (thrown) {
    const { error, detail } = mapDetectionError(thrown);
    return err(error, detail);
  } finally {
    cancelled.delete(taskId);
  }
}

const api: DetectionWorkerApi = {
  async extract(image: ImageBitmap | RawPicture, taskId: number, params: ExtractionParams): Promise<Result<ComponentSet, DetectionError>> {
    try {
      return await runTask(taskId, (cv) =>
        'data' in image ? extractPictureComponentsWith(cv, image, params) : extractComponentsWith(cv, toImageData(image), params),
      );
    } finally {
      if ('close' in image) image.close();
    }
  },
  async rasterize(picture: RawPicture, taskId: number, layout: RasterLayout): Promise<Result<PagePixels, DetectionError>> {
    const result = await runTask(taskId, (cv) => rasterizePictureWith(cv, picture, layout));
    return result.ok ? Comlink.transfer(result, [result.value.data.buffer]) : result;
  },
  async cancel(taskId: number): Promise<void> {
    cancelled.add(taskId);
  },
};

Comlink.expose(api);
