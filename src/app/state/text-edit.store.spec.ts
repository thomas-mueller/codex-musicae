import { TestBed } from '@angular/core/testing';

import { TEXT_METRICS } from '../../config/text-metrics';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { draftOf, newDraft } from '../core';
import { DocumentStore } from './document.store';
import { TextEditStore } from './text-edit.store';
import { fakeRenderer } from './testing/fake-renderer';
import { UiStore } from './ui.store';

const PLACEMENT = { pageIndex: 0, dx: 0, dy: 0 };
const START = { pageIndex: 0, at: { x: 1, y: 2 }, sizePt: 14, color: '#D32F2F', rotate: 0 } as const;

async function setup() {
  TestBed.configureTestingModule({ providers: provideTestPorts() });
  const doc = new DocumentStore('t', fakeRenderer());
  await doc.load(new Uint8Array([1]));
  const ui = TestBed.inject(UiStore);
  ui.hasDocument.set(true);
  ui.setTool('text');
  const edit = TestBed.inject(TextEditStore);
  const write = (value: string): void => {
    edit.open(doc, PLACEMENT, newDraft(START));
    edit.type(value);
  };
  return { doc, ui, edit, write };
}

describe('TextEditStore', () => {
  it('ANN-041 nothing is in the document before the text is confirmed, then it is one undo step and a change', async () => {
    const { doc, edit, write } = await setup();
    const events: string[] = [];
    doc.changes.subscribe((e) => events.push(e.type));
    write('dolce');
    expect(doc.texts()).toEqual([]);
    edit.commit();
    expect(doc.texts().map((t) => t.text)).toEqual(['dolce']);
    expect(events).toEqual(['change']);
    doc.undo();
    expect(doc.texts()).toEqual([]);
    doc.redo();
    expect(doc.texts().map((t) => t.text)).toEqual(['dolce']);
  });

  it('ANN-042 editing replaces the text in one step; discarding leaves it', async () => {
    const { doc, edit, write } = await setup();
    write('dolce');
    edit.commit();
    const [first] = doc.texts();
    edit.open(doc, PLACEMENT, draftOf(first!));
    edit.type('forte');
    edit.discard();
    expect(doc.texts()).toEqual([first]);
    edit.open(doc, PLACEMENT, draftOf(first!));
    edit.type('forte');
    edit.commit();
    expect(doc.texts().map((t) => t.text)).toEqual(['forte']);
    expect(doc.texts()[0]?.id).not.toBe(first?.id);
    doc.undo();
    expect(doc.texts()).toEqual([first]);
  });

  it('ANN-040 typing keeps only what the font can write', async () => {
    const { edit, write } = await setup();
    write('a♭\tb');
    expect(edit.session()?.draft.value).toBe('a b');
    expect(Object.keys(TEXT_METRICS.advances)).not.toContain('♭');
  });

  it('ANN-041 a text opened after another keeps being written', async () => {
    const { doc, edit, write } = await setup();
    write('a');
    TestBed.tick();
    edit.open(doc, PLACEMENT, newDraft(START));
    TestBed.tick();
    expect(edit.editing()).toBe(true);
    expect(doc.texts().map((t) => t.text)).toEqual(['a']);
  });

  it('ANN-041 another tool, another mode or no tool confirms the text', async () => {
    for (const leave of [(ui: UiStore) => ui.setTool('pen'), (ui: UiStore) => ui.setTool(null), (ui: UiStore) => ui.setMode('presentation')]) {
      TestBed.resetTestingModule();
      const { doc, ui, edit, write } = await setup();
      write('p');
      TestBed.tick();
      expect(edit.editing()).toBe(true);
      leave(ui);
      TestBed.tick();
      expect(edit.editing()).toBe(false);
      expect(doc.texts().map((t) => t.text)).toEqual(['p']);
    }
  });
});
