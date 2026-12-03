import { PDFArray, PDFDict, PDFRef, PDFString, StandardFontEmbedder, StandardFonts } from 'pdf-lib';
import type { PDFDocument, PDFHexString } from 'pdf-lib';

import { TUNABLES } from '../../../config/tunables';
import { PAGE_ROTATIONS } from '../../core/geometry';
import type { PageRotation } from '../../core/geometry';
import { arrayOf, colorOf, dictOf, name, numberOf, numbersOf, rgbOf, rounded, textOf } from './pdf-objects';

/**
 * DEC-201: what the app's texts and stamps have in common: an appearance stream drawn upright in its own box and turned by
 * its matrix, the annotation's usual entries and the private entry that keeps it editable.
 */
const PDF = TUNABLES.pdfWriter;
const RECT_LENGTH = 4;
/** The form matrix that turns an upright box with the page rotation. */
const MATRICES: Readonly<Record<PageRotation, number[]>> = {
  0: [1, 0, 0, 1, 0, 0],
  90: [0, 1, -1, 0, 0, 0],
  180: [-1, 0, 0, -1, 0, 0],
  270: [0, -1, 1, 0, 0, 0],
};

/** The name under which a content stream finds the built-in font. */
export const FONT = 'Helv';
/** The resources of a content stream that writes in the built-in font; inline, so that removing the annotation leaves no object behind. */
export function fontResources(baseFont: StandardFonts = StandardFonts.Helvetica): Readonly<Record<string, unknown>> {
  return { Font: { [FONT]: { Type: 'Font', Subtype: 'Type1', BaseFont: baseFont, Encoding: 'WinAnsiEncoding' } } };
}

/** A line as the string a content stream shows in that font. */
export function shownText(line: string): PDFHexString {
  const font = StandardFontEmbedder.for(StandardFonts.Helvetica as unknown as Parameters<typeof StandardFontEmbedder.for>[0]);
  return font.encodeText(line);
}

interface OwnAnnotation {
  readonly id: string;
  readonly color: string;
  readonly sizePt: number;
  readonly rotate: PageRotation;
}

interface Appearance {
  readonly subtype: string;
  readonly rect: readonly number[];
  /** The upright box the content is drawn in, from its origin. */
  readonly size: { readonly width: number; readonly height: number };
  readonly content: string;
  readonly resources: Readonly<Record<string, unknown>>;
  /** Further entries of the annotation and of its private entry. */
  readonly entries: Readonly<Record<string, unknown>>;
  readonly own?: Readonly<Record<string, unknown>>;
}

/** Creates the appearance stream and the annotation; returns the annotation, not yet on a page. */
export function buildOwn(doc: PDFDocument, note: OwnAnnotation, appearance: Appearance): PDFRef {
  const { context } = doc;
  const { subtype, rect, size, content, resources, entries, own } = appearance;
  const form = context.stream(content, {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: [0, 0, rounded(size.width), rounded(size.height)],
    Matrix: MATRICES[note.rotate],
    Resources: context.obj(resources as Record<string, never>),
  });
  const annotation = context.obj({
    Type: 'Annot',
    Subtype: subtype,
    Rect: rect.map(rounded),
    ...(entries as Record<string, never>),
    NM: PDFString.of(note.id),
    F: PDF.annotationFlags,
    T: PDFString.of(PDF.author),
    AP: { N: context.register(form) },
    [PDF.privateKey]: context.obj({
      V: PDF.privateVersion,
      Color: rgbOf(note.color).map(rounded),
      Size: note.sizePt,
      Rotate: note.rotate,
      ...(own as Record<string, never>),
    }),
  });
  return context.register(annotation);
}

interface FoundOwn extends OwnAnnotation {
  readonly pageIndex: number;
  /** [x0, y0, x1, y1] with x0 <= x1 and y0 <= y1. */
  readonly rect: readonly [number, number, number, number];
  readonly annotation: PDFDict;
  readonly own: PDFDict;
}

/** Null unless the annotation has the subtype, a name and a complete private entry of this app; others are left alone (SAV-013). */
function ownOf(annotation: PDFDict, subtype: string, pageIndex: number): FoundOwn | null {
  const own = dictOf(annotation, PDF.privateKey);
  if (!own || annotation.lookup(name('Subtype'))?.toString() !== `/${subtype}` || numberOf(own.lookup(name('V'))) !== PDF.privateVersion) {
    return null;
  }
  const id = textOf(annotation.lookup(name('NM')));
  const color = numbersOf(arrayOf(own, 'Color'));
  const sizePt = numberOf(own.lookup(name('Size')));
  const rotate = PAGE_ROTATIONS.find((r) => r === numberOf(own.lookup(name('Rotate'))));
  const corners = numbersOf(arrayOf(annotation, 'Rect'));
  if (id === null || color.length !== PDF.rgbComponents || sizePt === null || sizePt <= 0 || rotate === undefined || corners.length !== RECT_LENGTH) {
    return null;
  }
  // a rectangle may be written with any two opposite corners
  const [a = 0, b = 0, c = 0, d = 0] = corners;
  const rect = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)] as const;
  return { id, pageIndex, color: colorOf(color), sizePt, rotate, rect, annotation, own };
}

/** The app's annotations of a subtype that are indirect objects, page by page, in the order of the pages' annotations. */
export function ownAnnotations(doc: PDFDocument, subtype: string): FoundOwn[] {
  return doc.getPages().flatMap((page, pageIndex) => {
    const annots = page.node.lookupMaybe(name('Annots'), PDFArray);
    const found: FoundOwn[] = [];
    for (let i = 0; annots && i < annots.size(); i++) {
      const entry = annots.get(i);
      const annotation = entry instanceof PDFRef ? doc.context.lookupMaybe(entry, PDFDict) : undefined;
      const own = annotation ? ownOf(annotation, subtype, pageIndex) : null;
      if (own) {
        found.push(own);
      }
    }
    return found;
  });
}
