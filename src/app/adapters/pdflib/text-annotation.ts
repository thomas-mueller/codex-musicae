import { PDFHexString, PDFString, StandardFontEmbedder, StandardFonts } from 'pdf-lib';
import type { PDFDocument, PDFRef } from 'pdf-lib';

import { TEXT_METRICS } from '../../../config/text-metrics';
import { TUNABLES } from '../../../config/tunables';
import { textBoxSize, textLines, textRect } from '../../core/text-note';
import type { TextNote } from '../../core/text-note';
import { fixed, rgbOf, rounded } from './pdf-objects';

const PDF = TUNABLES.pdfWriter;
const FONT = 'Helv';
/** The form matrix that turns an upright box with the page rotation (DEC-201). */
const MATRICES: Readonly<Record<TextNote['rotate'], number[]>> = {
  0: [1, 0, 0, 1, 0, 0],
  90: [0, 1, -1, 0, 0, 0],
  180: [-1, 0, 0, -1, 0, 0],
  270: [0, -1, 1, 0, 0, 0],
};

/** One line below the other, from the top of an upright box of the given height; the strings in the font's encoding. */
function contentOf(note: TextNote, color: string, height: number): string {
  const font = StandardFontEmbedder.for(StandardFonts.Helvetica as unknown as Parameters<typeof StandardFontEmbedder.for>[0]);
  const lines = textLines(note.text).flatMap((line, index) => {
    const baseline = height - note.sizePt * (TEXT_METRICS.ascent + index * TEXT_METRICS.lineHeight);
    return [`1 0 0 1 0 ${fixed(baseline)} Tm`, `${font.encodeText(line).toString()} Tj`];
  });
  return ['q', `${color} rg`, 'BT', `/${FONT} ${fixed(note.sizePt)} Tf`, ...lines, 'ET', 'Q'].join('\n');
}

/**
 * SAV-018, DEC-201: the `/FreeText` annotation of one text with its appearance stream and the private entry that keeps it
 * editable; all resources are inline, so removing the two objects leaves nothing behind. Returns the annotation, not yet on
 * a page.
 */
export function buildText(doc: PDFDocument, note: TextNote): PDFRef {
  const { context } = doc;
  const { width, height } = textBoxSize(note.text, note.sizePt, TEXT_METRICS);
  const components = rgbOf(note.color).map(rounded);
  const color = components.map(fixed).join(' ');

  const form = context.stream(contentOf(note, color, height), {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: [0, 0, rounded(width), rounded(height)],
    Matrix: MATRICES[note.rotate],
    Resources: { Font: { [FONT]: { Type: 'Font', Subtype: 'Type1', BaseFont: StandardFonts.Helvetica, Encoding: 'WinAnsiEncoding' } } },
  });
  const annotation = context.obj({
    Type: 'Annot',
    Subtype: 'FreeText',
    Rect: textRect(note, TEXT_METRICS).map(rounded),
    Contents: PDFHexString.fromText(note.text),
    DA: PDFString.of(`${color} rg /${FONT} ${fixed(note.sizePt)} Tf`),
    BS: { W: 0 },
    Rotate: note.rotate,
    NM: PDFString.of(note.id),
    F: PDF.annotationFlags,
    T: PDFString.of(PDF.author),
    AP: { N: context.register(form) },
    [PDF.privateKey]: { V: PDF.privateVersion, Color: components, Size: note.sizePt, Rotate: note.rotate },
  });
  return context.register(annotation);
}
