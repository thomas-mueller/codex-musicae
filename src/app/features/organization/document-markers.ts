import { TUNABLES } from '../../../config/tunables';
import { isCrossFile, markMarkers, printIndex } from '../../core';
import type { FileRef, IncomingJump, MarkMarker } from '../../core';
import type { DocumentStore } from '../../state/document.store';
import type { SessionStore } from '../../state/session.store';
import { LABEL_FORMAT } from './label-format';

/** MRK-051: the playing-order numbers of a system of another open file; null while that file is not open. */
function numbersIn(session: SessionStore, reference: FileRef): readonly number[] | null {
  const other = session.sessionEntries().find((entry) => entry.ref.name === reference.file)?.document;
  const index = other === undefined ? null : printIndex(reference, other.pageSystemCounts());
  return other === undefined || index === null ? null : (other.numbers()[index - 1] ?? null);
}

/** MRK-037: the jumps of the other open files that name this one. A name that two open files share refers to neither. */
function incomingJumps(doc: DocumentStore, session: SessionStore): IncomingJump[] {
  const entries = session.sessionEntries();
  const name = entries.find((entry) => entry.document === doc)?.ref.name;
  if (name === undefined || entries.filter((entry) => entry.ref.name === name).length > 1) {
    return [];
  }
  return entries
    .filter((entry) => entry.document !== doc)
    .flatMap(({ ref, document }) =>
      document
        .systemMarks()
        .jumps.filter((jump) => isCrossFile(jump.to) && jump.to.file === name)
        .map((jump) => ({ file: ref.name, jump, previous: document.markPositions().jumps.get(jump.id)?.previous ?? null })),
    );
}

/** The marker chips of a document: what the pages show and, with the same labels, the marks list. MRK-031 */
export function documentMarkers(doc: DocumentStore, session: SessionStore): MarkMarker[] {
  return markMarkers({
    marks: doc.systemMarks(),
    incoming: incomingJumps(doc, session),
    systems: doc.systems(),
    pageSystemCounts: doc.pageSystemCounts(),
    positions: doc.markPositions(),
    numbers: doc.numbers(),
    format: LABEL_FORMAT,
    jumpColors: TUNABLES.colors.jumpPalette.length,
    bookmarkColors: TUNABLES.colors.bookmarkPalette.length,
    numbersIn: (reference) => numbersIn(session, reference),
    addedBreaks: doc.addedBreaks(),
  });
}
