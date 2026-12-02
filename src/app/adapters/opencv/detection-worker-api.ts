import type { ComponentSet, DetectionError, ExtractionParams } from '../../ports/detection-engine';
import type { RawPicture } from '../../ports/pdf-renderer';
import type { PagePixels, RasterLayout } from '../../ports/picture-rasterizer';
import type { Result } from '../../ports/result';

/** The API the detection worker exposes through Comlink (also the shape the main-thread proxy calls). */
export interface DetectionWorkerApi {
  /** Takes ownership of `image` (a bitmap is closed in the worker). A cancelled task still frees everything and answers `cancelled`. */
  extract(image: ImageBitmap | RawPicture, taskId: number, params: ExtractionParams): Promise<Result<ComponentSet, DetectionError>>;
  rasterize(picture: RawPicture, taskId: number, layout: RasterLayout): Promise<Result<PagePixels, DetectionError>>;
  cancel(taskId: number): Promise<void>;
}
