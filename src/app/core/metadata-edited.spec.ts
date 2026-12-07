// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { EMPTY_SYSTEM_MARKS } from './marks';
import { parseMetadata, serializeMetadata } from './metadata';
import type { EmbeddedMetadata, MetadataPage } from './metadata';
import { frozen } from '../../testing/deep-freeze';

const MAX_LENGTH = 20000;
const PARAMS = { minSystemWidth: 0.5, maxSystemWidth: 1, minSystemHeight: 0, maxSystemHeight: 1, dpi: 150 };
const PAGE: MetadataPage = { pageIndex: 0, width: 595, height: 842, state: 'done', systems: [{ x: 50, y: 100, width: 495, height: 120 }] };
const metadata = (page: MetadataPage): EmbeddedMetadata => ({
  schemaVersion: 4, appVersion: 'v', pageCount: 1, detection: { params: PARAMS, pages: [page] }, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {},
});
const written = (page: MetadataPage): string => serializeMetadata(frozen(metadata(page)));

describe('the mark of a hand edit in the embedded data', () => {
  it('ORG-041 an edited page is written with the key, last, and read back', () => {
    const page: MetadataPage = { ...PAGE, params: { ...PARAMS, dpi: 200 }, edited: true };
    const text = written(page);
    expect(text).toContain('"dpi":200},"edited":true}');
    expect(parseMetadata(text, MAX_LENGTH)).toStrictEqual({ kind: 'ok', value: metadata(page), pendingV1Marks: null });
  });

  it('ORG-041 a page as detected has no key, so such files are written as before', () => {
    expect(written(PAGE)).not.toContain('edited');
    expect(parseMetadata(written(PAGE), MAX_LENGTH)).toStrictEqual({ kind: 'ok', value: metadata(PAGE), pendingV1Marks: null });
  });

  it('ORG-041 SAV-003 the key can only be true', () => {
    for (const value of ['false', '1', '"true"', 'null']) {
      const text = written({ ...PAGE, edited: true }).replace('"edited":true', `"edited":${value}`);
      expect(parseMetadata(text, MAX_LENGTH)).toStrictEqual({ kind: 'invalid', reason: 'detection.pages[0].edited' });
    }
  });
});
