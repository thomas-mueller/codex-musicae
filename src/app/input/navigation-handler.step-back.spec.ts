import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { SessionStore } from '../state/session.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import { commandForKey } from './keyboard-input';
import { NavigationHandler } from './navigation-handler';

async function setup() {
  TestBed.configureTestingModule({ providers: provideTestPorts() });
  const ui = TestBed.inject(UiStore);
  TestBed.inject(ToolSettingsStore).follow({ sameColor: signal(true), stampTools: signal(2) });
  const session = TestBed.inject(SessionStore);
  await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
  const doc = session.activeDocument()!;
  const handler = TestBed.inject(NavigationHandler);
  const bus = TestBed.inject(CommandBus);
  const made: string[] = [];
  /** A step of the history, of the drawing or of the mark family. */
  const edit = (name: string, family: 'drawing' | 'marks' = 'drawing') =>
    doc.edits.record({ ...(family === 'marks' ? { change: {} } : {}), do: () => made.push(name), undo: () => made.splice(made.indexOf(name), 1) } as never);
  const pick = (action: () => void) => {
    action();
    TestBed.tick();
  };
  pick(() => ui.hasDocument.set(true));
  const backspace = () => bus.dispatch({ type: 'StepBack' });
  return { ui, doc, handler, made, edit, pick, backspace };
}

describe('Back and Backspace take back the steps of the tool in use', () => {
  it('NAV-038 Backspace is the key, Escape is not', () => {
    const key = (code: string) => commandForKey({ code, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, repeat: false });
    expect([key('Backspace'), key('Escape')]).toEqual([{ type: 'StepBack' }, { type: 'Back' }]);
  });

  it('NAV-038 one step per press, back to where the tool was picked and no further', async () => {
    const { ui, made, edit, pick, backspace } = await setup();
    edit('older');
    pick(() => ui.setTool('pen'));
    edit('first');
    edit('second');
    backspace();
    expect(made).toEqual(['older', 'first']);
    backspace();
    backspace();
    expect(made).toEqual(['older']);
  });

  it('NAV-038 without a tool, with another tool or another stamp tool, earlier steps stay', async () => {
    const { ui, made, edit, pick, backspace } = await setup();
    pick(() => ui.setTool('pen'));
    edit('pen');
    pick(() => ui.setTool(null));
    backspace();
    pick(() => ui.setTool('highlighter'));
    backspace();
    pick(() => ui.setTool('stamp'));
    edit('stamp');
    pick(() => TestBed.inject(ToolSettingsStore).selectStampSlot(1));
    backspace();
    expect(made).toEqual(['pen', 'stamp']);
  });

  it('NAV-038 a mark tool takes back its marks; a mark changed while the pen is active is not the pen\'s', async () => {
    const { ui, made, edit, pick, backspace } = await setup();
    pick(() => ui.setTool('pen'));
    edit('deleted in the list', 'marks');
    backspace();
    pick(() => ui.setOrgTool('stop'));
    edit('stop', 'marks');
    backspace();
    backspace();
    expect(made).toEqual(['deleted in the list']);
  });

  it('PLT-007 NAV-038 Android Back closes first, then takes back a step, then leaves the app to the system', async () => {
    const { ui, made, edit, pick, handler } = await setup();
    pick(() => ui.setTool('pen'));
    edit('stroke');
    ui.popup.set({ id: 'tool' });
    expect(handler.handleSystemBack()).toBe(true);
    expect(made).toEqual(['stroke']);
    expect(handler.handleSystemBack()).toBe(true);
    expect(made).toEqual([]);
    expect(handler.handleSystemBack()).toBe(false);
  });
});
