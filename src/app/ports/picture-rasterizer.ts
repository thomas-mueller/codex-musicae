/** Port PictureRasterizer (DET-037, NFR-028): page rasters made from a picture's samples, without the browser. */
import { InjectionToken } from '@angular/core';
import type { DetectionError } from './detection-engine';
import type { RawPicture } from './pdf-renderer';
import type { Result } from './result';

/** A raster and the place the picture takes in it, all in raster pixels; the place may reach beyond the raster. */
export interface RasterLayout {
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly y: number;
  readonly pictureWidth: number;
  readonly pictureHeight: number;
}

/** Opaque RGBA pixels. */
export interface PagePixels {
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

export interface PictureRasterizer {
  /** A white raster with the picture resized into its place. The picture's samples are taken (not usable afterwards). */
  rasterize(picture: RawPicture, layout: RasterLayout, signal: AbortSignal): Promise<Result<PagePixels, DetectionError>>;
}

export const PICTURE_RASTERIZER = new InjectionToken<PictureRasterizer>('PictureRasterizer');
