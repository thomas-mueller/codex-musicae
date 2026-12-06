// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { paramsParseCases, paramsSerializeCases } from './fixtures/metadata-params.cases';
import { EMPTY_SYSTEM_MARKS } from './marks';
import { parseMetadata, serializeMetadata } from './metadata';
import { frozen } from '../../testing/deep-freeze';

const MAX_LENGTH = 20000;
const SKIPPED = { pageIndex: 0, width: 595, height: 842, state: 'skipped', systems: [] } as const;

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

  it('SAV-020 schema 3 writes and reads a skipped page', () => {
    const detection = { params: { minSystemWidth: 0.5, maxSystemWidth: 1, minSystemHeight: 0, maxSystemHeight: 1, dpi: 150 }, pages: [SKIPPED] };
    const text = serializeMetadata({ schemaVersion: 3, appVersion: 'v', pageCount: 1, detection, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {} });
    expect(parseMetadata(text, MAX_LENGTH)).toMatchObject({ kind: 'ok', value: { detection } });
  });

  it('SAV-020 SAV-003 an older schema has no skipped pages', () => {
    const text = JSON.stringify({ schemaVersion: 2, appVersion: 'v', pageCount: 1, detection: { level: 'standard', pages: [SKIPPED] }, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {} });
    expect(parseMetadata(text, MAX_LENGTH)).toStrictEqual({ kind: 'invalid', reason: 'detection.pages[0].state' });
  });
});
