// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { EMPTY_SYSTEM_MARKS } from './marks';
import { parseMetadata, serializeMetadata } from './metadata';

const BASE = { appVersion: 'v', pageCount: 1, detection: null, marks: EMPTY_SYSTEM_MARKS, aspectRatio: {} };
const text = (schemaVersion: number, pageBreak?: unknown) => JSON.stringify({ schemaVersion, ...BASE, ...(pageBreak === undefined ? {} : { pageBreak }) });
const read = (json: string) => parseMetadata(json, 20000);

describe('metadata: slides per page', () => {
  it.each(['auto', 1, 2, 3, 4] as const)('SAV-022 %s is written last and read again', (pageBreak) => {
    const written = serializeMetadata({ schemaVersion: 4, ...BASE, pageBreak });
    expect(Object.keys(JSON.parse(written) as object).at(-1)).toBe('pageBreak');
    expect(read(written)).toMatchObject({ kind: 'ok', value: { schemaVersion: 4, pageBreak } });
  });

  it('SAV-022 without the key it is off, and off is not written', () => {
    const result = read(text(4));
    expect(result.kind === 'ok' && 'pageBreak' in result.value).toBe(false);
    expect(serializeMetadata({ schemaVersion: 4, ...BASE })).not.toContain('pageBreak');
  });

  it.each([2, 3])('SAV-022 SAV-002 a file of schema %i has no slides per page, whatever it holds', (schemaVersion) => {
    const result = read(text(schemaVersion, 2));
    expect(result.kind === 'ok' && 'pageBreak' in result.value).toBe(false);
  });

  it.each(['off', 0, 5, 1.5, '2', null, true])('SAV-022 SAV-004 %s is not a value of schema 4', (pageBreak) => {
    expect(read(text(4, pageBreak))).toEqual({ kind: 'invalid', reason: 'pageBreak' });
  });
});
