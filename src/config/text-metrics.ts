import { HELVETICA_ADVANCES } from './helvetica-widths';
import { TUNABLES } from './tunables';

/** What the screen, the hit test and the PDF writer measure a text annotation with (DEC-201): the same for all three. */
export const TEXT_METRICS = {
  advances: HELVETICA_ADVANCES,
  lineHeight: TUNABLES.textNote.lineHeight,
  ascent: TUNABLES.textNote.ascent,
  unitsPerSize: TUNABLES.textNote.unitsPerSize,
} as const;
