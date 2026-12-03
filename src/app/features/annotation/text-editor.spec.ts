import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideTestTransloco } from '../../../testing/transloco';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { newDraft } from '../../core';
import { TextInput } from '../../input/text-input';
import { DEVICE_INFO } from '../../ports/device-info';
import { synComposition } from '../../core/fixtures/annotation.cases';
import type { DocumentStore } from '../../state/document.store';
import { SessionStore } from '../../state/session.store';
import { TextEditStore } from '../../state/text-edit.store';
import { UiStore } from '../../state/ui.store';
import { TextEditor } from './text-editor';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));
const START = { pageIndex: 0, at: { x: 10, y: 700 }, sizePt: 14, color: '#D32F2F', rotate: 0 } as const;

/** The visible edge of the window as the editor is told it, and the surface it offers to the tap. */
const keyboard = { bottom: 10000, changed: (): void => undefined };
let surface: { focus(): void } | null = null;
const document_ = (fixture: { nativeElement: unknown }): Document => (fixture.nativeElement as HTMLElement).ownerDocument;

async function setup() {
  keyboard.bottom = 10000;
  TestBed.configureTestingModule({
    providers: [
      ...provideTestPorts(),
      provideTestTransloco(),
      {
        provide: DEVICE_INFO,
        useValue: {
          deviceMemoryGb: () => 4,
          devicePixelRatio: () => 1,
          prefersReducedMotion: () => false,
          screenSize: () => ({ width: 1280, height: 800 }),
          visibleBottom: () => keyboard.bottom,
          onVisibleBottomChange: (callback: () => void) => {
            keyboard.changed = callback;
            return () => undefined;
          },
        },
      },
    ],
  });
  const input = TestBed.inject(TextInput);
  const attach = input.attach.bind(input);
  vi.spyOn(input, 'attach').mockImplementation((attached) => {
    surface = attached;
    return attach(attached);
  });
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

  it('ANN-040 takes the focus inside the tap with the cursor behind the text, and gives it up when the text is confirmed from outside', async () => {
    const { doc, edit, field, fixture } = await setup();
    document_(fixture).body.appendChild(fixture.nativeElement);
    edit.open(doc, { pageIndex: 0, dx: 0, dy: 0 }, { ...newDraft(START), value: 'rit.' });
    TestBed.inject(TextInput);
    surface!.focus();
    expect(document_(fixture).activeElement).toBe(field);
    expect([field.value, field.selectionStart]).toEqual(['rit.', 4]);
    edit.commit();
    await fixture.whenStable();
    expect(document_(fixture).activeElement).not.toBe(field);
    fixture.nativeElement.remove();
  });

  it('ANN-041 a press on the stage does not confirm: the stage tells a tap from a pinch', async () => {
    const { edit, fixture, type } = await setup();
    type('mf');
    const stage = document_(fixture).createElement('div');
    stage.setAttribute('appPointerStage', '');
    document_(fixture).body.appendChild(stage);
    stage.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(edit.editing()).toBe(true);
    stage.remove();
  });

  it('ANN-040 moves the slide up by as much as an on-screen keyboard would cover, and back', async () => {
    const { edit, fixture, field } = await setup();
    const host = fixture.nativeElement as HTMLElement;
    const stageElement = document_(fixture).createElement('div');
    const slide = document_(fixture).createElement('div');
    stageElement.appendChild(slide);
    slide.appendChild(host);
    const rect = (top: number, bottom: number): DOMRect => ({ top, bottom }) as DOMRect;
    stageElement.getBoundingClientRect = () => rect(0, 600);
    field.getBoundingClientRect = () => rect(500, 540);
    keyboard.bottom = 520; // covers the lower 20 px of the input
    keyboard.changed();
    expect(slide.style.translate).toBe('0 -20px');
    keyboard.bottom = 100; // far more than the input can rise without leaving the stage
    keyboard.changed();
    expect(slide.style.translate).toBe('0 -440px');
    keyboard.bottom = 900;
    keyboard.changed();
    expect(slide.style.translate).toBe('');
    keyboard.bottom = 520;
    keyboard.changed();
    edit.discard();
    await fixture.whenStable();
    expect(slide.style.translate).toBe('');
  });
});
