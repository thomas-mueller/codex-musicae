// @vitest-environment node
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';

import { TUNABLES } from '../../../config/tunables';
import { fixture, qpdfCheck } from '../../../testing/pdf-fixtures';
import { seededRandom } from '../../../testing/seeded-random';
import { PAGE_ROTATIONS } from '../../core/geometry';
import type { StampNote } from '../../core/stamp-note';
import type { PdfEdits } from '../../ports/pdf-writer';
import { createPdfWriterApi } from './pdf-writer-api';

const SCORE = 'IMSLP799145-PMLP14377-tiff2pdf_-2.pdf';
const SEEDS = 20;
const SYMBOLS = TUNABLES.stamps.symbols.map((symbol) => symbol.id);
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

async function stampsOf(bytes: Uint8Array): Promise<StampNote[]> {
  const listed = await api.listAnnotations(bytes);
  return listed.ok ? listed.value.stamps.map((s) => s.note) : [];
}

const note = (patch: Partial<StampNote> = {}): StampNote => ({
  id: 'a', pageIndex: 0, at: { x: 100, y: 700 }, symbol: 'p', sizePt: 20, color: '#d32f2f', rotate: 0, ...patch,
});

describe('stamps in the PDF', () => {
  it('SAV-018 writes a /Stamp with an appearance stream of paths and no font, a text stamp with the built-in font', async () => {
    const doc = await PDFDocument.load(await apply(fixture(SCORE), { addStamp: [note(), note({ id: 'b', symbol: 'dc' })] }));
    const annots = doc.getPages()[0]!.node.lookup(n('Annots'), PDFArray);
    const resources = (i: number): string => {
      const annotation = annots.lookup(i, PDFDict);
      expect(annotation.lookup(n('Subtype'))?.toString()).toBe('/Stamp');
      const form = annotation.lookup(n('AP'), PDFDict).lookup(n('N')) as unknown as { dict: PDFDict };
      return form.dict.lookup(n('Resources'), PDFDict).toString();
    };
    expect(resources(0)).not.toContain('Font');
    expect(resources(1)).toContain('/Helvetica');
  });

  it('ANN-058 an altered note name is written as text followed by the outline of its symbol', async () => {
    const doc = await PDFDocument.load(await apply(fixture(SCORE), { addStamp: [note({ symbol: 'name-fr-re-flat' })] }));
    const annotation = doc.getPages()[0]!.node.lookup(n('Annots'), PDFArray).lookup(0, PDFDict);
    const form = annotation.lookup(n('AP'), PDFDict).lookup(n('N')) as unknown as { contents: Uint8Array };
    const stream = new TextDecoder().decode(form.contents);
    expect(stream).toContain('Tj');
    expect(stream.indexOf(' c\n')).toBeGreaterThan(stream.indexOf('ET'));
    expect(stream.trimEnd()).toMatch(/f\s+Q$/);
  });

  it('SAV-018 seeded property: every symbol, size, color and rotation is read back as written', async () => {
    const score = await blankPages();
    for (let seed = 1; seed <= SEEDS; seed++) {
      const random = seededRandom(seed);
      const channel = (): string => random.below(256).toString(16).padStart(2, '0');
      const notes = [0, 1, 2, 3].map((index): StampNote => ({
        id: `s${seed}-${index}`,
        pageIndex: random.below(5),
        at: { x: random.below(60000) / 100, y: random.below(80000) / 100 },
        symbol: SYMBOLS[(seed * 4 + index) % SYMBOLS.length]!,
        sizePt: TUNABLES.stamps.size.min + 2 * random.below(10),
        color: `#${channel()}${channel()}${channel()}`,
        rotate: PAGE_ROTATIONS[random.below(PAGE_ROTATIONS.length)]!,
      }));
      const read = await stampsOf(await apply(score, { addStamp: notes }));
      expect(read).toHaveLength(notes.length);
      for (const written of notes) {
        const back = read.find((r) => r.id === written.id)!;
        expect({ ...back, at: written.at }, `seed ${seed}`).toEqual(written);
        expect(back.at.x).toBeCloseTo(written.at.x, 3);
        expect(back.at.y).toBeCloseTo(written.at.y, 3);
      }
    }
  });

  it('SAV-018 every symbol of the list can be written into a sound file', async () => {
    const all = SYMBOLS.map((symbol) => note({ id: symbol, symbol }));
    expect(await stampsOf(await apply(fixture(SCORE), { addStamp: all }))).toHaveLength(SYMBOLS.length);
  });

  it('SAV-013 SAV-018 a /Stamp of another program is neither read nor changed; removing an own one deletes its two objects', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    const foreign = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Stamp', Rect: [5, 5, 100, 30], NM: PDFString.of('foreign') }));
    page.node.set(n('Annots'), doc.context.obj([foreign]));
    const written = await apply(await doc.save(), { addStamp: [note()] });
    expect((await stampsOf(written)).map((s) => s.id)).toEqual(['a']);
    // as in the app, the save that removes also writes the embedded data (else qpdf warns about the unused numbers)
    const removed = await apply(written, { removeInk: [{ pageIndex: 0, annotationRef: 'nm:a' }], embeddedJson: '{}' });
    expect(await stampsOf(removed)).toEqual([]);
    const after = await PDFDocument.load(removed);
    expect(after.getPages()[0]!.node.lookup(n('Annots'), PDFArray).size()).toBe(1);
    const objects = async (bytes: Uint8Array): Promise<number> => (await PDFDocument.load(bytes)).context.enumerateIndirectObjects().length;
    const kept = await apply(written, { embeddedJson: '{}' });
    expect((await objects(kept)) - (await objects(removed))).toBe(2);
  });

  it('ANN-058 cresc. is written in the oblique Helvetica', async () => {
    const doc = await PDFDocument.load(await apply(fixture(SCORE), { addStamp: [note({ symbol: 'cresc' })] }));
    const annotation = doc.getPages()[0]!.node.lookup(n('Annots'), PDFArray).lookup(0, PDFDict);
    const form = annotation.lookup(n('AP'), PDFDict).lookup(n('N')) as unknown as { dict: PDFDict };
    expect(form.dict.lookup(n('Resources'), PDFDict).toString()).toContain('/Helvetica-Oblique');
  });
});
