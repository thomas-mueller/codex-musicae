import { TUNABLES } from '../../../config/tunables';
import { isCrossFile, markMarkers, pagesOfNumbers } from '../../core';
import type { IncomingJump, MarkMarker } from '../../core';
import type { DocumentStore } from '../../state/document.store';
import type { SessionStore } from '../../state/session.store';
import { LABEL_FORMAT } from './label-format';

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
        .map((jump) => {
          const previous = document.markPositions().jumps.get(jump.id)?.previous;
          return { file: ref.name, jump, previousPage: previous === undefined || previous === null ? null : (pagesOfNumbers(document.numbers(), document.systems()).get(previous) ?? null) };
        }),
    );
}

/** The marker chips of a document: what the pages show and, with the same labels, the marks list. MRK-031 */
export function documentMarkers(doc: DocumentStore, session: SessionStore, pagePrefix: string): MarkMarker[] {
  return markMarkers({
    marks: doc.systemMarks(),
    incoming: incomingJumps(doc, session),
    systems: doc.systems(),
    pageSystemCounts: doc.pageSystemCounts(),
    positions: doc.markPositions(),
    numbers: doc.numbers(),
    format: { ...LABEL_FORMAT, pagePrefix },
    jumpColors: TUNABLES.colors.jumpPalette.length,
    bookmarkColors: TUNABLES.colors.bookmarkPalette.length,
  });
}
