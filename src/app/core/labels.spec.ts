// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { formatLabelCases, LABEL_FORMAT } from './fixtures/labels.cases';
import { formatLabel } from './labels';
import { frozen } from '../../testing/deep-freeze';

describe('formatLabel', () => {
  for (const c of formatLabelCases) {
    it(`${c.req} ${c.id} ${c.name}`, () => {
      expect(formatLabel(frozen(c.input), frozen(LABEL_FORMAT))).toBe(c.expected);
    });
  }
});
