/**
 * core/text-edit — the writing of one text, from the tap that opens it to the confirmation. Requirements: ANN-040…ANN-042,
 * ANN-044. The states are "nothing is written" (no draft) and "writing" (a draft); confirming a draft gives the change it
 * made, discarding it gives none.
 */
import { sanitizeText, trimmedText } from './text-note';
import type { TextAction, TextMetrics, TextNote } from './text-note';

export interface TextDraft {
  /** The text being changed; null for a new one. */
  readonly before: TextNote | null;
  /** Everything of the text but its id; size and color of an existing text stay (ANN-044). */
  readonly pageIndex: number;
  readonly at: TextNote['at'];
  readonly sizePt: number;
  readonly color: string;
  readonly rotate: TextNote['rotate'];
  /** What the input holds. */
  readonly value: string;
}

export function newDraft(start: Pick<TextDraft, 'pageIndex' | 'at' | 'sizePt' | 'color' | 'rotate'>): TextDraft {
  return { ...start, before: null, value: '' };
}

export function draftOf(note: TextNote): TextDraft {
  const { pageIndex, at, sizePt, color, rotate, text } = note;
  return { before: note, pageIndex, at, sizePt, color, rotate, value: text };
}

export function typeDraft(draft: TextDraft, value: string, metrics: TextMetrics): TextDraft {
  return { ...draft, value: sanitizeText(value, metrics) };
}

/**
 * ANN-042: a blank new text creates nothing, a blank existing text is deleted, an unchanged one is no change; every other
 * confirmation gives a text with the new id (a change replaces the annotation, DEC-201).
 */
export function finishDraft(draft: TextDraft, newId: string): TextAction | null {
  const { before, value, ...rest } = draft;
  const text = trimmedText(value);
  if (text === '') {
    return before === null ? null : { kind: 'text', before, after: null };
  }
  return before?.text === text ? null : { kind: 'text', before, after: { ...rest, id: newId, text } };
}
