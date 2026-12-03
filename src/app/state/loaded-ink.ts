import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TEXT_METRICS } from '../../config/text-metrics';
import { sanitizeText, trimmedText } from '../core';
import type { InkStroke, StampNote, TextNote } from '../core';
import type { ExistingInk, ExistingStamp, ExistingText } from '../ports/pdf-writer';

/** A stroke, text or stamp that is part of the file, with the reference needed to remove it from there. */
interface LoadedInk {
  readonly strokeId: string;
  readonly pageIndex: number;
  readonly annotationRef: string;
}

/** Below this opacity a stroke is a highlighter and blends with multiply (SAV-006: the file does not say). */
const OPAQUE = 1;

/**
 * SAV-006, ANN-005: the strokes of the file as model strokes. The id is the annotation name (`/NM`) or, without one, its
 * reference. Strokes without points, on pages the document does not have, or with an id that is already taken stay in the
 * file but are not shown.
 */
export function loadInk(existing: readonly ExistingInk[], pageCount: number): { strokes: InkStroke[]; saved: LoadedInk[] } {
  const strokes: InkStroke[] = [];
  const saved: LoadedInk[] = [];
  const taken = new Set<string>();
  for (const ink of existing) {
    const id = ink.strokeId ?? ink.annotationRef;
    if (ink.points.length === 0 || ink.pageIndex < 0 || ink.pageIndex >= pageCount || taken.has(id)) {
      continue;
    }
    taken.add(id);
    strokes.push({
      id,
      pageIndex: ink.pageIndex,
      points: ink.points,
      color: ink.color,
      widthPt: ink.widthPt,
      opacity: ink.opacity,
      multiply: ink.opacity < OPAQUE,
    });
    saved.push({ strokeId: id, pageIndex: ink.pageIndex, annotationRef: ink.annotationRef });
  }
  return { strokes, saved };
}

/**
 * SAV-018: the app's texts of the file as model texts. Characters another app wrote into one that the font cannot hold are
 * left out here, because the text is written anew when an undo brings it back. Blank texts, texts on pages the document
 * does not have and ids that are already taken stay in the file but are not shown.
 */
export function loadTexts(
  existing: readonly ExistingText[],
  pageCount: number,
  takenIds: Iterable<string>,
): { texts: TextNote[]; saved: LoadedInk[] } {
  const texts: TextNote[] = [];
  const saved: LoadedInk[] = [];
  const taken = new Set(takenIds);
  for (const { annotationRef, note } of existing) {
    const text = trimmedText(sanitizeText(note.text, TEXT_METRICS));
    if (text === '' || note.pageIndex < 0 || note.pageIndex >= pageCount || taken.has(note.id)) {
      continue;
    }
    taken.add(note.id);
    texts.push({ ...note, text });
    saved.push({ strokeId: note.id, pageIndex: note.pageIndex, annotationRef });
  }
  return { texts, saved };
}

/**
 * SAV-018: the app's stamps of the file as model stamps. A symbol this version does not have (a newer one wrote it), a page
 * the document does not have or an id that is already taken stays in the file but is not shown.
 */
export function loadStamps(
  existing: readonly ExistingStamp[],
  pageCount: number,
  takenIds: Iterable<string>,
): { stamps: StampNote[]; saved: LoadedInk[] } {
  const stamps: StampNote[] = [];
  const saved: LoadedInk[] = [];
  const taken = new Set(takenIds);
  for (const { annotationRef, note } of existing) {
    if (!Object.hasOwn(STAMP_SHAPES, note.symbol) || note.pageIndex < 0 || note.pageIndex >= pageCount || taken.has(note.id)) {
      continue;
    }
    taken.add(note.id);
    stamps.push(note);
    saved.push({ strokeId: note.id, pageIndex: note.pageIndex, annotationRef });
  }
  return { stamps, saved };
}
