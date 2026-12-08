import { EMPTY_SYSTEM_MARKS, parseMetadata, serializeMetadata } from '../core';
import { DetectionRun } from './detection-run';
import { DocumentStore } from './document.store';
import { fakeRenderer } from './testing/fake-renderer';

const VERSION = 'v0.15.0-1-gabc';
const PAGE = { width: 600, height: 800 };
const OTHER_PARAMS = { minSystemWidth: 0.4, maxSystemWidth: 0.9, minSystemHeight: 0.05, maxSystemHeight: 0.5, dpi: 200 };

async function readyDoc(pageCount = 2): Promise<DocumentStore> {
  const doc = new DocumentStore('t1', fakeRenderer('invalid', pageCount));
  await doc.load(new Uint8Array([1]));
  return doc;
}

describe('DocumentStore metadata (M15 S1)', () => {
  it('SAV-015 a fresh document has no detection, no marks and no ratios', async () => {
    const doc = await readyDoc();
    expect(doc.buildMetadata(VERSION)).toEqual({
      schemaVersion: 4,
      appVersion: VERSION,
      pageCount: 2,
      detection: null,
      marks: EMPTY_SYSTEM_MARKS,
      aspectRatio: {},
    });
  });

  it('SAV-015 detection is written only for a complete run; failed pages have no systems', async () => {
    const doc = await readyDoc();
    doc.detection.reset(2);
    doc.detection.finish(0, 'done', { pageIndex: 0, ...PAGE, systems: [{ x: 1, y: 2, width: 3, height: 4 }] });
    expect(doc.buildMetadata(VERSION).detection).toBeNull();
    doc.detection.finish(1, 'failed', null);
    expect(doc.buildMetadata(VERSION).detection).toEqual({
      params: doc.detection.params(),
      pages: [
        { pageIndex: 0, ...PAGE, state: 'done', systems: [{ x: 1, y: 2, width: 3, height: 4 }] },
        { pageIndex: 1, ...PAGE, state: 'failed', systems: [] },
      ],
    });
  });

  it('SAV-015 MRK-014 during a re-run the active results are still written: the saved marks are read against them', async () => {
    const doc = await readyDoc(1);
    doc.detection.reset(1);
    doc.detection.finish(0, 'done', { pageIndex: 0, ...PAGE, systems: [] });
    const written = doc.buildMetadata(VERSION).detection;
    expect(written).not.toBeNull();
    const candidate = new DetectionRun();
    candidate.reset(1);
    doc.candidate.set(candidate);
    expect(doc.buildMetadata(VERSION).detection).toEqual(written);
  });

  it('SLD-032 SAV-022 the slides per page are stored in the file and restored; "off" is not written', async () => {
    const source = await readyDoc();
    expect('pageBreak' in source.buildMetadata(VERSION)).toBe(false);
    source.pageBreak.set(2);
    const parsed = parseMetadata(serializeMetadata(source.buildMetadata(VERSION)), 20000);
    const target = await readyDoc();
    if (parsed.kind === 'ok') {
      target.hydrateFromMetadata(parsed.value);
    }
    expect(target.pageBreak()).toBe(2);
  });

  it('SAV-002 SAV-004 build, serialize, parse and hydrate round trip', async () => {
    const source = await readyDoc();
    source.detection.reset(2);
    source.detection.finish(0, 'done', { pageIndex: 0, ...PAGE, systems: [{ x: 10, y: 20, width: 300, height: 100 }] });
    source.detection.finish(1, 'failed', null);
    source.detection.params.set(OTHER_PARAMS);
    const first = { pageIndex: 0, system: 1 };
    source.replaceMarks({ ...EMPTY_SYSTEM_MARKS, jumps: [{ id: 2, from: first, to: first, pass: 1 }], breaks: [{ at: first }], stops: [{ at: first }], nextJumpId: 3 });
    source.ratioOverride.set({ landscape: 1.5 });
    const meta = source.buildMetadata(VERSION);

    const parsed = parseMetadata(serializeMetadata(meta), 20000);
    expect(parsed.kind).toBe('ok');
    if (parsed.kind !== 'ok') {
      return;
    }
    const target = await readyDoc();
    target.hydrateFromMetadata(parsed.value);
    expect(target.buildMetadata(VERSION)).toEqual(meta);
    expect(target.detectionComplete()).toBe(true);
    expect(target.detection.params()).toEqual(OTHER_PARAMS);
    expect(target.systemMarks().nextJumpId).toBe(3);
  });

  it('DET-023 hydrating without detection leaves detection untouched', async () => {
    const doc = await readyDoc();
    doc.hydrateFromMetadata({
      schemaVersion: 4,
      appVersion: VERSION,
      pageCount: 2,
      detection: null,
      marks: { ...EMPTY_SYSTEM_MARKS, breaks: [{ at: { pageIndex: 1, system: 1 } }] },
      aspectRatio: { portrait: 0.7 },
    });
    expect(doc.detection.states()).toEqual([]);
    expect(doc.systemMarks().breaks).toEqual([{ at: { pageIndex: 1, system: 1 } }]); // no junction view without systems
    expect(doc.ratioOverride()).toEqual({ portrait: 0.7 });
  });
});
