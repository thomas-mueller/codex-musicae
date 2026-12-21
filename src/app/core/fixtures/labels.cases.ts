/**
 * Fixtures: core/labels
 * Requirements: MRK-011, MRK-012, MRK-036, MRK-051, MRK-052
 * Expected values were derived by hand from the requirements. V2-M10 S3 replaced the cases of the print-order labels, the
 * refinements of V2-M19 those of the playing-order numbers by page numbers (docs/changelog.md).
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { LabelFormat, LabelInput } from '../labels';

export const LABEL_FORMAT: LabelFormat = {
  jumpArrow: '→', passPrefix: '×', breakSeparator: '|', pagePrefix: 'p.', unknown: '–',
};

export const formatLabelCases: ReadonlyArray<{ id: string; req: string; name: string; input: LabelInput; expected: string }> = [
  { id: 'L01', req: 'MRK-052', name: 'a jump with pass 1 shows the pass', input: { kind: 'jump', previous: 4, next: 5, pass: 1 }, expected: 'p. 4 → p. 5 ×1' },
  { id: 'L02', req: 'MRK-052', name: 'two-digit pages and pass', input: { kind: 'jump', previous: 14, next: 15, pass: 12 }, expected: 'p. 14 → p. 15 ×12' },
  { id: 'L03', req: 'MRK-052', name: 'a jump that is never reached', input: { kind: 'jump', previous: null, next: null, pass: 2 }, expected: '– → – ×2' },
  { id: 'L04', req: 'MRK-051', name: 'a slide break', input: { kind: 'break', previous: 3, next: 4 }, expected: 'p. 3 | p. 4' },
  { id: 'L05', req: 'MRK-051', name: 'a slide break at the end of the order', input: { kind: 'break', previous: 5, next: null }, expected: 'p. 5 | –' },
  { id: 'L06', req: 'MRK-051', name: 'a stop', input: { kind: 'stop', previous: 6 }, expected: 'p. 6' },
  { id: 'L07', req: 'MRK-051', name: 'a start mark shows the page of its system', input: { kind: 'start', page: 1 }, expected: 'p. 1' },
  { id: 'L08', req: 'MRK-036', name: 'the text of a start mark follows the page', input: { kind: 'start', page: 8, text: 'Intro' }, expected: 'p. 8 Intro' },
  { id: 'L09', req: 'MRK-051', name: 'a bookmark shows the page of its system', input: { kind: 'bookmark', page: 12 }, expected: 'p. 12' },
  { id: 'L10', req: 'MRK-011', name: 'user text follows the pass', input: { kind: 'jump', previous: 4, next: 5, pass: 3, text: 'D.S. al coda' }, expected: 'p. 4 → p. 5 ×3 D.S. al coda' },
  { id: 'L11', req: 'MRK-011', name: 'empty text adds nothing', input: { kind: 'stop', previous: 2, text: '' }, expected: 'p. 2' },
  { id: 'L12', req: 'MRK-011', name: 'blank text adds nothing', input: { kind: 'stop', previous: 2, text: '   ' }, expected: 'p. 2' },
  { id: 'L13', req: 'MRK-012', name: 'a jump into another file names the file and the page there', input: { kind: 'jump', previous: 4, next: null, pass: 1, target: { file: 'Coda.pdf', page: 3 } }, expected: 'p. 4 → Coda.pdf p. 3 ×1' },
  { id: 'L14', req: 'MRK-012', name: 'a bookmark into another file with text', input: { kind: 'bookmark', page: 2, target: { file: 'Op. 1: Allegro.pdf', page: 5 }, text: 'Trio' }, expected: 'p. 2 Op. 1: Allegro.pdf p. 5 Trio' },
  { id: 'L15', req: 'MRK-012', name: 'a jump of another file where it arrives', input: { kind: 'incoming', source: { file: 'Sonata.pdf', page: 4 }, page: 3, pass: 1 }, expected: 'Sonata.pdf p. 4 → p. 3 ×1' },
  { id: 'L16', req: 'MRK-012', name: 'an incoming jump that is never reached', input: { kind: 'incoming', source: { file: 'Sonata.pdf', page: null }, page: 2, pass: 2, text: 'Coda' }, expected: 'Sonata.pdf – → p. 2 ×2 Coda' },
];
