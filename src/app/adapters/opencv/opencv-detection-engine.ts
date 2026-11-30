import * as Comlink from 'comlink';

import type { ComponentSet, DetectionEngine, DetectionError, ExtractionParams } from '../../ports/detection-engine';
import type { RawPicture } from '../../ports/pdf-renderer';
import type { PagePixels, PictureRasterizer, RasterLayout } from '../../ports/picture-rasterizer';
import { err } from '../../ports/result';
import type { Result } from '../../ports/result';
import { mapDetectionError } from './map-error';
import type { DetectionWorkerApi } from './detection-worker-api';

/** Creates the one dedicated detection worker (DET-002) and its Comlink proxy. */
function createDetectionWorkerApi(): DetectionWorkerApi {
  const worker = new Worker(new URL('../workers/detection.worker', import.meta.url), { type: 'module' });
  return Comlink.wrap<DetectionWorkerApi>(worker);
}

/** Main-thread proxy of the OpenCV worker. The worker is created on first use. */
export class OpenCvDetectionEngine implements DetectionEngine, PictureRasterizer {
  private worker: DetectionWorkerApi | null = null;
  private nextTaskId = 0;

  constructor(private readonly createWorkerApi: () => DetectionWorkerApi = createDetectionWorkerApi) {}

  extractComponents(image: ImageBitmap | RawPicture, signal: AbortSignal, params: ExtractionParams): Promise<Result<ComponentSet, DetectionError>> {
    if (signal.aborted) {
      if ('close' in image) image.close();
      return Promise.resolve(err('cancelled'));
    }
    return this.run(signal, (worker, taskId) => worker.extract(Comlink.transfer(image, [transferableOf(image)]), taskId, params));
  }

  rasterize(picture: RawPicture, layout: RasterLayout, signal: AbortSignal): Promise<Result<PagePixels, DetectionError>> {
    if (signal.aborted) {
      return Promise.resolve(err('cancelled'));
    }
    return this.run(signal, (worker, taskId) => worker.rasterize(Comlink.transfer(picture, [transferableOf(picture)]), taskId, layout));
  }

  private run<T>(signal: AbortSignal, task: (worker: DetectionWorkerApi, taskId: number) => Promise<Result<T, DetectionError>>): Promise<Result<T, DetectionError>> {
    const worker = (this.worker ??= this.createWorkerApi());
    const taskId = this.nextTaskId++;
    return new Promise((resolve) => {
      const onAbort = (): void => {
        void worker.cancel(taskId).catch(() => undefined);
        resolve(err('cancelled'));
      };
      signal.addEventListener('abort', onAbort, { once: true });
      task(worker, taskId).then(
        (result) => resolve(result),
        (thrown: unknown) => {
          const { error, detail } = mapDetectionError(thrown);
          resolve(err(error, detail));
        },
      ).finally(() => signal.removeEventListener('abort', onAbort));
    });
  }
}

/** What moves to the worker instead of being copied. */
const transferableOf = (image: ImageBitmap | RawPicture): Transferable => ('data' in image ? (image.data.buffer as ArrayBuffer) : image);
