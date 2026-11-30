import { TUNABLES } from '../../../config/tunables';
import type { ComponentSet, ExtractionParams } from '../../ports/detection-engine';
import type { RawPicture } from '../../ports/pdf-renderer';
import type { PagePixels, RasterLayout } from '../../ports/picture-rasterizer';
import { componentsOfGray, withOwnedMats } from './extract-components';
import type { CvLike, CvMat, Own } from './extract-components';

export interface CvPictureMat extends CvMat {
  readonly data: Uint8Array;
}

/** The part of the OpenCV.js namespace that works on a picture's samples. */
export interface CvPictureLike extends CvLike {
  readonly CV_8UC1: number;
  readonly CV_8UC3: number;
  readonly INTER_LINEAR: number;
  readonly COLOR_RGB2GRAY: number;
  readonly COLOR_GRAY2RGBA: number;
  readonly COLOR_RGB2RGBA: number;
  Mat: { new (): CvPictureMat; new (rows: number, cols: number, type: number): CvPictureMat };
}

const { white, bitsPerByte, rgbChannels, rgbaChannels } = TUNABLES.detection.picture;

/** The samples as a Mat of one byte per channel: gray stays one channel, colour becomes three; transparency lies over white. */
function samplesMat(cv: CvPictureLike, { data, width, height, format }: RawPicture, own: Own): CvPictureMat {
  const mat = own(new cv.Mat(height, width, format === 'gray1' ? cv.CV_8UC1 : cv.CV_8UC3));
  const to = mat.data; // read after the allocation: a growing OpenCV heap replaces its views
  if (format === 'gray1') {
    const rowBytes = Math.ceil(width / bitsPerByte);
    for (let y = 0, out = 0; y < height; y++) {
      for (let x = 0; x < width; x++, out++) {
        const byte = data[y * rowBytes + Math.floor(x / bitsPerByte)] ?? 0;
        to[out] = (byte >> (bitsPerByte - 1 - (x % bitsPerByte))) & 1 ? white : 0;
      }
    }
  } else if (format === 'rgb') {
    to.set(data.subarray(0, width * height * rgbChannels));
  } else {
    for (let i = 0, out = 0; i < width * height * rgbaChannels; i += rgbaChannels) {
      const alpha = data[i + rgbChannels] ?? white;
      for (let channel = 0; channel < rgbChannels; channel++, out++) {
        to[out] = Math.round(((data[i + channel] ?? 0) * alpha + white * (white - alpha)) / white);
      }
    }
  }
  return mat;
}

/** DET-037: `extractComponentsWith` for a picture's samples. */
export function extractPictureComponentsWith(cv: CvPictureLike, picture: RawPicture, params: ExtractionParams): ComponentSet {
  return withOwnedMats((own) => {
    let gray = samplesMat(cv, picture, own);
    if (picture.format !== 'gray1') {
      const color = gray;
      gray = own(new cv.Mat());
      cv.cvtColor(color, gray, cv.COLOR_RGB2GRAY);
    }
    return componentsOfGray(cv, gray, picture, params, own);
  });
}

/** DET-037, NFR-028: a white raster with the picture in its place, resized by area averaging where it shrinks. */
export function rasterizePictureWith(cv: CvPictureLike, picture: RawPicture, layout: RasterLayout): PagePixels {
  return withOwnedMats((own) => {
    const source = samplesMat(cv, picture, own);
    const sized = own(new cv.Mat());
    const shrinks = layout.pictureWidth < picture.width || layout.pictureHeight < picture.height;
    cv.resize(source, sized, new cv.Size(layout.pictureWidth, layout.pictureHeight), 0, 0, shrinks ? cv.INTER_AREA : cv.INTER_LINEAR);
    const rgba = own(new cv.Mat());
    cv.cvtColor(sized, rgba, picture.format === 'gray1' ? cv.COLOR_GRAY2RGBA : cv.COLOR_RGB2RGBA);
    const data = new Uint8ClampedArray(layout.width * layout.height * rgbaChannels).fill(white);
    const left = Math.max(0, layout.x);
    const across = Math.min(layout.width, layout.x + layout.pictureWidth) - left;
    const bottom = Math.min(layout.height, layout.y + layout.pictureHeight);
    const from = rgba.data;
    for (let y = Math.max(0, layout.y); y < bottom && across > 0; y++) {
      const start = ((y - layout.y) * layout.pictureWidth + (left - layout.x)) * rgbaChannels;
      data.set(from.subarray(start, start + across * rgbaChannels), (y * layout.width + left) * rgbaChannels);
    }
    return { data, width: layout.width, height: layout.height };
  });
}
