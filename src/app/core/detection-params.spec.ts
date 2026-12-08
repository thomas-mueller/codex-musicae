// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { TUNABLES } from '../../config/tunables';
import { adaptiveBlockSizeFor, renderScaleFor, selectionParamsFor } from './detection-params';
import { blockSizeCases } from './fixtures/component-boxes.cases';

describe('adaptiveBlockSizeFor', () => {
  for (const c of blockSizeCases) {
    it(`DET-033 ${c.id}: ${c.name}`, () => {
      expect(adaptiveBlockSizeFor(c.dpi, { dpi: c.referenceDpi, blockSize: c.referenceBlock }, c.minimum)).toBe(c.expected);
    });
  }
});

describe('detection tunables', () => {
  const { adaptiveBlockReference, adaptiveBlockSizeMin, pointsPerInch, defaultParams, fullWidthSystemRatio, adaptiveC } = TUNABLES.detection;

  it('DET-033 the V1 resolutions give exactly the V1 block sizes and render scales', () => {
    expect([100, 150, 200].map((dpi) => adaptiveBlockSizeFor(dpi, adaptiveBlockReference, adaptiveBlockSizeMin))).toEqual([31, 47, 63]);
    expect([100, 150, 200].map((dpi) => renderScaleFor(dpi, pointsPerInch))).toEqual([100 / 72, 150 / 72, 200 / 72]);
  });

  it('DET-032 DET-033 the default parameters are the V1 standard width and resolution, systems from 2 % to 50 % of the page high', () => {
    expect(defaultParams).toEqual({ minSystemWidth: 0.5, maxSystemWidth: 1, minSystemHeight: 0.02, maxSystemHeight: 0.5, dpi: 150 });
    expect([fullWidthSystemRatio, adaptiveC]).toEqual([0.75, 15]);
  });
});

describe('selectionParamsFor', () => {
  it('DET-031 DET-033 maps the four limits and takes the full-width ratio from outside the parameters', () => {
    const params = { minSystemWidth: 0.1, maxSystemWidth: 0.2, minSystemHeight: 0.3, maxSystemHeight: 0.4, dpi: 150 };
    expect(selectionParamsFor(params, 0.75)).toEqual({ minSystemWidthRatio: 0.1, fullWidthSystemRatio: 0.75, maxSystemWidthRatio: 0.2, minSystemHeightRatio: 0.3, maxSystemHeightRatio: 0.4 });
  });
});
