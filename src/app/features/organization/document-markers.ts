import { TUNABLES } from '../../../config/tunables';
import { markMarkers, printIndex } from '../../core';
import type { FileRef, MarkMarker } from '../../core';
import type { DocumentStore } from '../../state/document.store';
import type { SessionStore } from '../../state/session.store';
import { LABEL_FORMAT } from './label-format';

/** MRK-051: the playing-order numbers of a system of another open file; null while that file is not open. */
function numbersIn(session: SessionStore, reference: FileRef): readonly number[] | null {
  const other = session.sessionEntries().find((entry) => entry.ref.name === reference.file)?.document;
  const index = other === undefined ? null : printIndex(reference, other.pageSystemCounts());
  return other === undefined || index === null ? null : (other.numbers()[index - 1] ?? null);
}

/** The marker chips of a document: what the pages show and, with the same labels, the marks list. MRK-031 */
export function documentMarkers(doc: DocumentStore, session: SessionStore): MarkMarker[] {
  return markMarkers({
    marks: doc.systemMarks(),
    systems: doc.systems(),
    pageSystemCounts: doc.pageSystemCounts(),
    positions: doc.markPositions(),
    numbers: doc.numbers(),
    format: LABEL_FORMAT,
    jumpColors: TUNABLES.colors.jumpPalette.length,
    bookmarkColors: TUNABLES.colors.bookmarkPalette.length,
    numbersIn: (reference) => numbersIn(session, reference),
  });
}
