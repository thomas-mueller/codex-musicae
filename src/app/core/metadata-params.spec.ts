import { describe, expect, it } from 'vitest';

import { paramsParseCases, paramsSerializeCases } from './fixtures/metadata-params.cases';
import { parseMetadata, serializeMetadata } from './metadata';
import { frozen } from '../../testing/deep-freeze';

const MAX_LENGTH = 20000;

describe('detection parameters in the embedded data', () => {
  for (const c of paramsSerializeCases) {
    it(`SAV-019 ${c.id}: ${c.name}`, () => {
      expect(serializeMetadata(frozen(c.metadata))).toBe(c.expectedText);
    });
  }

  for (const c of paramsParseCases) {
    it(`SAV-019 SAV-003 ${c.id}: ${c.name}`, () => {
      expect(parseMetadata(c.text, MAX_LENGTH)).toStrictEqual(c.expected);
    });
  }
});
