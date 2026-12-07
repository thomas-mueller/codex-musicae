import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { attachSheet, sheetClient } from '../../testing/draw-surface';
import { provideTestPorts } from '../../testing/provide-test-ports';
import type { Point, Rect } from '../core';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { TextEditStore } from '../state/text-edit.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { UiStore } from '../state/ui.store';
import { TextInput } from './text-input';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));
const STAGE: Rect = { x: 0, y: 0, width: 800, height: 600 };

async function setup() {
  TestBed.configureTestingModule({ providers: provideTestPorts() });
  const session = TestBed.inject(SessionStore);
  await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
  await settle();
  const doc = session.activeDocument() as DocumentStore;
  doc.detection.reset(2);
  const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
  for (const pageIndex of [0, 1]) {
    doc.detection.finish(pageIndex, 'done', { pageIndex, width: 600, height: 800, systems });
  }
  const ui = TestBed.inject(UiStore);
  ui.hasDocument.set(true);
  ui.setTool('text');
  const focus = vi.fn();
  const input = TestBed.inject(TextInput);
  input.attach({ focus });
  attachSheet({});
  const edit = TestBed.inject(TextEditStore);
  /** A tap on point `p` of the page. */
  const tap = (p: Point): void => input.tap(sheetClient(p, STAGE), STAGE);
  return { doc, edit, focus, tap, settings: TestBed.inject(ToolSettingsStore) };
}

describe('TextInput', () => {
  it('ANN-021 ANN-039 ANN-040 a tap on the page starts a text there in the pen color and the text size, and focuses the input', async () => {
    const { edit, focus, tap, settings, doc } = await setup();
    await settings.ready;
    await settings.setColor('pen', settings.palette('pen')[1]!);
    await settings.setTextSize(20);
    tap({ x: 50, y: 20 });
    expect(edit.session()?.draft).toMatchObject({ before: null, color: settings.palette('pen')[1], sizePt: 20, value: '', pageIndex: 0 });
    expect(focus).toHaveBeenCalledTimes(1);
    expect(doc.texts()).toEqual([]);
  });

  it('ANN-041 ANN-042 while writing a tap only confirms; the next tap on the text opens it', async () => {
    const { edit, focus, tap, doc } = await setup();
    tap({ x: 50, y: 20 });
    edit.type('cresc.');
    tap({ x: 60, y: 80 });
    expect(edit.editing()).toBe(false);
    expect(doc.texts().map((t) => t.text)).toEqual(['cresc.']);
    expect(focus).toHaveBeenCalledTimes(1);
    tap({ x: 55, y: 20 });
    expect(edit.session()?.draft.before).toBe(doc.texts()[0]);
    expect(edit.session()?.draft.value).toBe('cresc.');
  });

});
