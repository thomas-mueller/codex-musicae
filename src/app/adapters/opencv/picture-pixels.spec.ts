// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { extractPictureComponentsWith, rasterizePictureWith } from './picture-pixels';
import type { CvPictureLike, CvPictureMat } from './picture-pixels';

const GRAY = 1;
const COLOR = 3;
const RGBA = 4;

/** A fake whose Mats hold bytes: `resize` keeps the samples (the sizes of the cases are equal), `cvtColor` widens or takes the first channel. */
function fakeCv() {
  const mats: { deleted: number }[] = [];
  const resizes: unknown[][] = [];
  const grays: number[][] = [];
  class Mat implements CvPictureMat {
    deleted = 0;
    data: Uint8Array;
    channels: number;
    constructor(rows = 0, cols = 0, type = GRAY) {
      this.channels = type;
      this.data = new Uint8Array(rows * cols * type);
      mats.push(this);
    }
    intAt(): number {
      return 0;
    }
    delete(): void {
      this.deleted++;
    }
  }
  const cv = {
    CV_8UC1: GRAY,
    CV_8UC3: COLOR,
    INTER_AREA: 3,
    INTER_LINEAR: 1,
    COLOR_RGB2GRAY: 7,
    COLOR_GRAY2RGBA: 9,
    COLOR_RGB2RGBA: 0,
    CV_32S: 4,
    ADAPTIVE_THRESH_MEAN_C: 0,
    THRESH_BINARY_INV: 1,
    Mat,
    Size: class {},
    resize: (from: Mat, to: Mat, _size: object, _fx: number, _fy: number, interpolation: number) => {
      resizes.push([interpolation]);
      to.data = from.data.slice();
      to.channels = from.channels;
    },
    cvtColor: (from: Mat, to: Mat, code: number) => {
      const pixels = from.data.length / from.channels;
      to.channels = code === 7 ? GRAY : RGBA;
      to.data = new Uint8Array(pixels * to.channels);
      for (let i = 0; i < pixels; i++) {
        for (let c = 0; c < to.channels; c++) to.data[i * to.channels + c] = c === COLOR ? 255 : from.data[i * from.channels + Math.min(c, from.channels - 1)]!;
      }
    },
    adaptiveThreshold: (image: Mat) => grays.push([...image.data]),
    connectedComponentsWithStats: () => 1,
  } as unknown as CvPictureLike;
  return { cv, mats, resizes, grays };
}

const PARAMS = { blockSize: 31, c: 15 };

describe('picture samples in OpenCV', () => {
  it('DET-037 unpacks 1-bit rows that are filled up to whole bytes, the first pixel in the highest bit', () => {
    const { cv, grays } = fakeCv();
    // 10 pixels in 2 bytes per row
    const data = new Uint8Array([0b10100000, 0b01000000, 0b00000001, 0b10000000]);
    const set = extractPictureComponentsWith(cv, { data, width: 10, height: 2, format: 'gray1' }, PARAMS);
    expect(grays[0]).toEqual([255, 0, 255, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 255, 255, 0]);
    expect([set.width, set.height]).toEqual([10, 2]);
  });

  it('DET-037 lays transparent samples over white', () => {
    const { cv, grays } = fakeCv();
    const data = new Uint8Array([0, 0, 0, 255, 0, 0, 0, 0]);
    extractPictureComponentsWith(cv, { data, width: 2, height: 1, format: 'rgba' }, PARAMS);
    expect(grays[0]).toEqual([0, 255]);
  });

  it('DET-037 NFR-028 places the picture in a white raster and cuts what reaches beyond it', () => {
    const { cv } = fakeCv();
    const data = new Uint8Array([10, 10, 10, 20, 20, 20]);
    const made = rasterizePictureWith(cv, { data, width: 2, height: 1, format: 'rgb' }, { width: 3, height: 2, x: 2, y: 1, pictureWidth: 2, pictureHeight: 1 });
    const gray = [...made.data].filter((_, i) => i % RGBA === 0);
    expect(gray).toEqual([255, 255, 255, 255, 255, 10]);
    expect([made.width, made.height]).toEqual([3, 2]);
  });

  it('DET-037 shrinks by area averaging and enlarges linearly', () => {
    const { cv, resizes } = fakeCv();
    const picture = { data: new Uint8Array(1), width: 2, height: 1, format: 'gray1' as const };
    const layout = { width: 4, height: 4, x: 0, y: 0, pictureHeight: 1 };
    rasterizePictureWith(cv, picture, { ...layout, pictureWidth: 1 });
    rasterizePictureWith(cv, picture, { ...layout, pictureWidth: 4 });
    expect(resizes).toEqual([[cv.INTER_AREA], [cv.INTER_LINEAR]]);
  });

  it('NFR-011 deletes every Mat exactly once', () => {
    const { cv, mats } = fakeCv();
    const picture = { data: new Uint8Array(3), width: 1, height: 1, format: 'rgb' as const };
    extractPictureComponentsWith(cv, picture, PARAMS);
    rasterizePictureWith(cv, picture, { width: 1, height: 1, x: 0, y: 0, pictureWidth: 1, pictureHeight: 1 });
    expect(mats.length).toBeGreaterThan(0);
    expect(mats.every((mat) => mat.deleted === 1)).toBe(true);
  });
});
