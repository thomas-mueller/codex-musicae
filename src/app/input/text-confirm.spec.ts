import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { TextEditStore } from '../state/text-edit.store';
import { UiStore } from '../state/ui.store';
import { NavigationHandler } from './navigation-handler';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

async function setup() {
  TestBed.configureTestingModule({ providers: provideTestPorts() });
  const session = TestBed.inject(SessionStore);
  await session.openFiles([
    { ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true },
    { ref: { id: 'b', name: 'b.pdf' }, bytes: new Uint8Array([2]), writable: true },
  ]);
  await settle();
  const doc = session.activeDocument() as DocumentStore;
  const ui = TestBed.inject(UiStore);
  ui.hasDocument.set(true);
  ui.setTool('text');
  const edit = TestBed.inject(TextEditStore);
  const write = (value: string): void =>
    edit.open(doc, { pageIndex: 0, dx: 0, dy: 0 }, { before: null, pageIndex: 0, at: { x: 1, y: 1 }, sizePt: 14, color: '#000000', rotate: 0, value });
  return { session, doc, edit, write };
}

describe('confirming a text that is being typed', () => {
  it('ANN-041 the Back button confirms it before anything else', async () => {
    const { doc, edit, write } = await setup();
    const handler = TestBed.inject(NavigationHandler);
    write('p');
    expect(handler.handleBack()).toBe(true);
    expect(edit.editing()).toBe(false);
    expect(doc.texts().map((t) => t.text)).toEqual(['p']);
  });

  it('ANN-041 changing to another file confirms it, into the file it was typed in', async () => {
    const { session, doc, edit, write } = await setup();
    write('f');
    session.setActive(session.tabs()[0]!.id);
    expect(edit.editing()).toBe(false);
    expect(doc.texts().map((t) => t.text)).toEqual(['f']);
  });
});
