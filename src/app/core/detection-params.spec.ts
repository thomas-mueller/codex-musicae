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
  const { levels, adaptiveBlockReference, adaptiveBlockSizeMin, pointsPerInch, defaultParams } = TUNABLES.detection;

  it('DET-033 the resolution of every V1 level gives exactly its render scale and block size', () => {
    for (const level of Object.values(levels)) {
      expect(renderScaleFor(level.dpi, pointsPerInch)).toBe(level.renderScale);
      expect(adaptiveBlockSizeFor(level.dpi, adaptiveBlockReference, adaptiveBlockSizeMin)).toBe(level.adaptiveBlockSize);
    }
  });

  it('DET-032 the default parameters are the V1 standard values with unrestricted new limits', () => {
    expect(defaultParams).toEqual({ minSystemWidth: levels.standard.minSystemWidthRatio, maxSystemWidth: 1, minSystemHeight: 0, maxSystemHeight: 1, dpi: levels.standard.dpi });
  });
});

describe('selectionParamsFor', () => {
  it('DET-031 DET-033 maps the four limits and takes the full-width ratio from outside the parameters', () => {
    const params = { minSystemWidth: 0.1, maxSystemWidth: 0.2, minSystemHeight: 0.3, maxSystemHeight: 0.4, dpi: 150 };
    expect(selectionParamsFor(params, 0.75)).toEqual({ minSystemWidthRatio: 0.1, fullWidthSystemRatio: 0.75, maxSystemWidthRatio: 0.2, minSystemHeightRatio: 0.3, maxSystemHeightRatio: 0.4 });
  });
});
