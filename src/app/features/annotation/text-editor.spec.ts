import { TestBed } from '@angular/core/testing';

import { provideTestTransloco } from '../../../testing/transloco';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { newDraft } from '../../core';
import { synComposition } from '../../core/fixtures/annotation.cases';
import type { DocumentStore } from '../../state/document.store';
import { SessionStore } from '../../state/session.store';
import { TextEditStore } from '../../state/text-edit.store';
import { UiStore } from '../../state/ui.store';
import { TextEditor } from './text-editor';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));
const START = { pageIndex: 0, at: { x: 10, y: 700 }, sizePt: 14, color: '#D32F2F', rotate: 0 } as const;

async function setup() {
  TestBed.configureTestingModule({ providers: [...provideTestPorts(), provideTestTransloco()] });
  const session = TestBed.inject(SessionStore);
  await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
  await settle();
  const doc = session.activeDocument() as DocumentStore;
  const ui = TestBed.inject(UiStore);
  ui.hasDocument.set(true);
  ui.setTool('text');
  const fixture = TestBed.createComponent(TextEditor);
  fixture.componentRef.setInput('composition', synComposition);
  fixture.componentRef.setInput('scale', 1);
  await fixture.whenStable();
  const edit = TestBed.inject(TextEditStore);
  const field = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
  edit.open(doc, { pageIndex: 0, dx: 0, dy: 0 }, newDraft(START));
  await fixture.whenStable();
  const type = (value: string): void => {
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  return { doc, edit, field, fixture, type };
}

describe('TextEditor', () => {
  it('ANN-040 ANN-041 previews in the color of the text and keeps what is typed, in several lines', async () => {
    const { edit, field, type } = await setup();
    expect(field.classList).toContain('open');
    expect(field.style.color).toBe('rgb(211, 47, 47)');
    type('a\nb♭');
    expect(edit.session()?.draft.value).toBe('a\nb');
    expect(field.value).toBe('a\nb');
  });

  it('ANN-041 a press outside the stage confirms', async () => {
    const { doc, edit, fixture, type } = await setup();
    type('mf');
    (fixture.nativeElement as HTMLElement).ownerDocument.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(edit.editing()).toBe(false);
    expect(doc.texts().map((t) => t.text)).toEqual(['mf']);
  });

  it('ANN-041 Escape discards', async () => {
    const { doc, edit, field, type } = await setup();
    type('mf');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(edit.editing()).toBe(false);
    expect(doc.texts()).toEqual([]);
  });
});
