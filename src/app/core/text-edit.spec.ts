// @vitest-environment node
import { TEXT_METRICS } from '../../config/text-metrics';
import { draftOf, finishDraft, newDraft, typeDraft } from './text-edit';
import type { TextNote } from './text-note';

const start = { pageIndex: 1, at: { x: 10, y: 20 }, sizePt: 14, color: '#D32F2F', rotate: 0 } as const;
const existing: TextNote = { ...start, id: 'old', text: 'piano', sizePt: 20, color: '#000000' };

describe('writing a text', () => {
  it('ANN-040 ANN-042 a new text that stays blank creates nothing', () => {
    expect(finishDraft(newDraft(start), 'n')).toBeNull();
    expect(finishDraft(typeDraft(newDraft(start), '  \n ', TEXT_METRICS), 'n')).toBeNull();
  });

  it('ANN-041 confirming gives a new text with its lines', () => {
    const draft = typeDraft(newDraft(start), 'poco\nrit.\n', TEXT_METRICS);
    expect(finishDraft(draft, 'n')).toEqual({ kind: 'text', before: null, after: { ...start, id: 'n', text: 'poco\nrit.' } });
  });

  it('ANN-042 ANN-044 a changed text gets a new id and keeps size, color and place', () => {
    const change = finishDraft(typeDraft(draftOf(existing), 'forte', TEXT_METRICS), 'n');
    expect(change).toEqual({ kind: 'text', before: existing, after: { ...existing, id: 'n', text: 'forte' } });
  });

  it('ANN-042 an unchanged text is no change, a cleared one is deleted', () => {
    expect(finishDraft(draftOf(existing), 'n')).toBeNull();
    expect(finishDraft(typeDraft(draftOf(existing), '', TEXT_METRICS), 'n')).toEqual({ kind: 'text', before: existing, after: null });
  });
});
