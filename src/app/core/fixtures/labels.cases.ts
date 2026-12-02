/**
 * Fixtures: core/labels
 * Requirements: MRK-011, MRK-012, MRK-036, MRK-051, MRK-052
 * Expected values were derived by hand from the requirements. V2-M10 S3 replaced the cases of the print-order labels
 * (docs/changelog.md).
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { LabelFormat, LabelInput } from '../labels';

export const LABEL_FORMAT: LabelFormat = {
  jumpArrow: '→', passPrefix: '×', breakSeparator: '|', numberSeparator: ', ', unknown: '–',
};

export const formatLabelCases: ReadonlyArray<{ id: string; req: string; name: string; input: LabelInput; expected: string }> = [
  { id: 'L01', req: 'MRK-052', name: 'a jump with pass 1 shows the pass', input: { kind: 'jump', previous: 4, next: 5, pass: 1 }, expected: '4 → 5 ×1' },
  { id: 'L02', req: 'MRK-052', name: 'two-digit numbers and pass', input: { kind: 'jump', previous: 14, next: 15, pass: 12 }, expected: '14 → 15 ×12' },
  { id: 'L03', req: 'MRK-052', name: 'a jump that is never reached', input: { kind: 'jump', previous: null, next: null, pass: 2 }, expected: '– → – ×2' },
  { id: 'L04', req: 'MRK-051', name: 'a slide break', input: { kind: 'break', previous: 3, next: 4 }, expected: '3 | 4' },
  { id: 'L05', req: 'MRK-051', name: 'a slide break at the end of the order', input: { kind: 'break', previous: 5, next: null }, expected: '5 | –' },
  { id: 'L06', req: 'MRK-051', name: 'a stop', input: { kind: 'stop', previous: 6 }, expected: '6' },
  { id: 'L07', req: 'MRK-051', name: 'a start mark has no automatic part', input: { kind: 'start' }, expected: '' },
  { id: 'L08', req: 'MRK-036', name: 'a start mark shows its text', input: { kind: 'start', text: 'Intro' }, expected: 'Intro' },
  { id: 'L09', req: 'MRK-051', name: 'a bookmark has no automatic part', input: { kind: 'bookmark' }, expected: '' },
  { id: 'L10', req: 'MRK-011', name: 'user text follows the pass', input: { kind: 'jump', previous: 4, next: 5, pass: 3, text: 'D.S. al coda' }, expected: '4 → 5 ×3 D.S. al coda' },
  { id: 'L11', req: 'MRK-011', name: 'empty text adds nothing', input: { kind: 'stop', previous: 2, text: '' }, expected: '2' },
  { id: 'L12', req: 'MRK-011', name: 'blank text adds nothing', input: { kind: 'stop', previous: 2, text: '   ' }, expected: '2' },
  { id: 'L13', req: 'MRK-012', name: 'a jump into a file that is not open names it', input: { kind: 'jump', previous: 4, next: null, pass: 1, target: { file: 'Coda.pdf', numbers: null } }, expected: '4 → Coda.pdf ×1' },
  { id: 'L14', req: 'MRK-012', name: 'a jump into an open file adds the numbers there', input: { kind: 'jump', previous: 4, next: null, pass: 1, target: { file: 'Coda.pdf', numbers: [3, 9] } }, expected: '4 → Coda.pdf 3, 9 ×1' },
  { id: 'L15', req: 'MRK-012', name: 'a system of the other file that is never played', input: { kind: 'bookmark', target: { file: 'Coda.pdf', numbers: [] } }, expected: 'Coda.pdf –' },
  { id: 'L16', req: 'MRK-012', name: 'a bookmark into a closed file with text', input: { kind: 'bookmark', target: { file: 'Op. 1: Allegro.pdf', numbers: null }, text: 'Trio' }, expected: 'Op. 1: Allegro.pdf Trio' },
];
