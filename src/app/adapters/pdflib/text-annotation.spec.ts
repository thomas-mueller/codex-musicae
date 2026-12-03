// @vitest-environment node
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';

import { HELVETICA_ADVANCES } from '../../../config/helvetica-widths';
import { TUNABLES } from '../../../config/tunables';
import { fixture, qpdfCheck } from '../../../testing/pdf-fixtures';
import { seededRandom } from '../../../testing/seeded-random';
import { PAGE_ROTATIONS } from '../../core/geometry';
import type { TextNote } from '../../core/text-note';
import type { PdfEdits } from '../../ports/pdf-writer';
import { createPdfWriterApi } from './pdf-writer-api';

const SCORE = 'IMSLP799145-PMLP14377-tiff2pdf_-2.pdf';
const SEEDS = 20;
const CHARACTERS = [...Object.keys(HELVETICA_ADVANCES), '\n', '(', ')', '\\'];
const n = (s: string): PDFName => PDFName.of(s);
const api = createPdfWriterApi();
/** Five blank pages: the property tests write many files, and a scan makes each of them slow under coverage. */
async function blankPages(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 5; i++) {
    doc.addPage([600, 800]);
  }
  return doc.save();
}
let task = 0;

async function apply(bytes: Uint8Array, edits: Partial<PdfEdits>): Promise<Uint8Array> {
  const result = await api.apply(bytes, { addInk: [], removeInk: [], embeddedJson: null, ...edits }, 'x.json', ++task);
  if (!result.ok) {
    throw new Error(result.error);
  }
  qpdfCheck(result.value);
  return result.value;
}

async function textsOf(bytes: Uint8Array): Promise<TextNote[]> {
  const listed = await api.listAnnotations(bytes);
  return listed.ok ? listed.value.texts.map((t) => t.note) : [];
}

async function annotationsOf(bytes: Uint8Array): Promise<PDFDict[]> {
  const doc = await PDFDocument.load(bytes);
  const annots = doc.getPages()[0]?.node.lookupMaybe(n('Annots'), PDFArray);
  return Array.from({ length: annots?.size() ?? 0 }, (_, i) => annots!.lookup(i, PDFDict));
}

const note = (patch: Partial<TextNote> = {}): TextNote => ({
  id: 'a', pageIndex: 0, at: { x: 100, y: 700 }, text: 'Grüße (1) \\ €\nzweite', sizePt: 14, color: '#d32f2f', rotate: 0, ...patch,
});

/** A random text the way the app writes one: not blank, no blank space at the end. */
function randomNote(seed: number, index: number): TextNote {
  const random = seededRandom(seed * 100 + index);
  const text = `x${Array.from({ length: random.below(30) }, () => CHARACTERS[random.below(CHARACTERS.length)]).join('')}x`;
  const channel = (): string => random.below(256).toString(16).padStart(2, '0');
  return {
    id: `n${seed}-${index}`,
    pageIndex: random.below(5),
    at: { x: random.below(60000) / 100, y: random.below(80000) / 100 },
    text,
    sizePt: TUNABLES.textNote.size.min + 2 * random.below(5),
    color: `#${channel()}${channel()}${channel()}`,
    rotate: PAGE_ROTATIONS[random.below(PAGE_ROTATIONS.length)]!,
  };
}

describe('text annotations in the PDF', () => {
  it('SAV-018 writes a /FreeText with contents, default appearance, appearance stream and the private entry', async () => {
    const [written] = await annotationsOf(await apply(fixture(SCORE), { addText: [note()] }));
    expect(written?.lookup(n('Subtype'))?.toString()).toBe('/FreeText');
    expect(written?.get(n('C'))).toBeUndefined();
    expect(written?.lookup(n('DA'))?.toString()).toContain('/Helv 14 Tf');
    expect(written?.lookup(n('AP'), PDFDict).get(n('N'))).toBeDefined();
    expect(written?.lookup(n(TUNABLES.pdfWriter.privateKey), PDFDict).lookup(n('V'))?.toString()).toBe('1');
  });

  it('SAV-018 seeded property: every text is read back as it was written', async () => {
    const score = await blankPages();
    for (let seed = 1; seed <= SEEDS; seed++) {
      const notes = [0, 1, 2].map((index) => randomNote(seed, index));
      const read = await textsOf(await apply(score, { addText: notes }));
      expect(read.map((r) => r.id).sort()).toEqual(notes.map((w) => w.id).sort());
      for (const written of notes) {
        const back = read.find((r) => r.id === written.id)!;
        expect({ ...back, at: written.at }, `seed ${seed}`).toEqual(written);
        expect(back.at.x).toBeCloseTo(written.at.x, 3);
        expect(back.at.y).toBeCloseTo(written.at.y, 3);
      }
    }
  });

  it('SAV-018 removing a text deletes its two objects', async () => {
    const score = fixture(SCORE);
    const objects = async (bytes: Uint8Array): Promise<number> => (await PDFDocument.load(bytes)).context.enumerateIndirectObjects().length;
    const written = await apply(score, { addText: [note(), note({ id: 'b' })] });
    const removed = await apply(written, { removeInk: [{ pageIndex: 0, annotationRef: 'nm:a' }] });
    expect((await textsOf(removed)).map((t) => t.id)).toEqual(['b']);
    expect((await objects(written)) - (await objects(removed))).toBe(2);
  });

  it('SAV-013 SAV-018 a /FreeText of another program is neither read nor changed, and the app text is no ink', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    const foreign = doc.context.register(
      doc.context.obj({ Type: 'Annot', Subtype: 'FreeText', Rect: [5, 5, 100, 30], NM: PDFString.of('foreign'), Contents: PDFString.of('theirs') }),
    );
    page.node.set(n('Annots'), doc.context.obj([foreign]));
    const bytes = await apply(await doc.save(), { addText: [note()] });
    const listed = await api.listAnnotations(bytes);
    expect(listed.ok && listed.value.ink).toEqual([]);
    expect((await textsOf(bytes)).map((t) => t.id)).toEqual(['a']);
    expect((await annotationsOf(bytes))[0]?.lookup(n('Contents'))?.toString()).toBe('(theirs)');
  });

  it('SAV-018 a move by another program is followed: the place is that of the rectangle', async () => {
    const doc = await PDFDocument.load(await apply(fixture(SCORE), { addText: [note()] }));
    const annotation = doc.getPages()[0]!.node.lookup(n('Annots'), PDFArray).lookup(0, PDFDict);
    const rect = annotation.lookup(n('Rect'), PDFArray).asArray().map((v) => Number(v.toString()));
    annotation.set(n('Rect'), doc.context.obj(rect.map((v, i) => v + (i % 2 === 0 ? 11 : 7))));
    const [moved] = await textsOf(await doc.save());
    expect(moved?.at.x).toBeCloseTo(111, 3);
    expect(moved?.at.y).toBeCloseTo(707, 3);
  });

  it('SAV-013 an annotation with an incomplete or foreign-version private entry is left alone', async () => {
    const doc = await PDFDocument.load(await apply(await blankPages(), { addText: [note(), note({ id: 'b' }), note({ id: 'c' })] }));
    const annots = doc.getPages()[0]!.node.lookup(n('Annots'), PDFArray);
    annots.lookup(0, PDFDict).lookup(n(TUNABLES.pdfWriter.privateKey), PDFDict).delete(n('Size'));
    annots.lookup(1, PDFDict).lookup(n(TUNABLES.pdfWriter.privateKey), PDFDict).set(n('V'), doc.context.obj(2));
    annots.lookup(2, PDFDict).delete(n('Contents'));
    expect(await textsOf(await doc.save())).toEqual([]);
  });
});
