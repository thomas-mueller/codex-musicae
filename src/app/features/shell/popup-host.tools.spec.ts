import { TestBed } from '@angular/core/testing';

import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { UiStore } from '../../state/ui.store';
import type { Tool } from '../../state/ui.store';
import { PopupHost } from './popup-host';
import { POPUP_TOOLS, TOOL_ENTRIES } from './tool-area';
import { POPUP_TOOL_SETTINGS } from './tool-button';

async function sheetOf(tool: Tool): Promise<HTMLElement> {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v0' }] });
  const ui = TestBed.inject(UiStore);
  ui.setMode('annotation'); // the app opens in organization mode
  ui.setViewport(800, 380); // compact
  ui.hasDocument.set(true);
  ui.setTool(tool);
  ui.openPopup(POPUP_TOOL_SETTINGS);
  const fixture = TestBed.createComponent(PopupHost);
  await fixture.whenStable();
  return overlayRoot(); // a sheet is an overlay
}

describe('PopupHost, the menus of the tools in the compact layout', () => {
  it.each([
    ['pen', 'app-tool-popup'],
    ['highlighter', 'app-tool-popup'],
    ['text', 'app-text-popup'],
    ['stamp', 'app-stamp-popup'],
  ] as const)('UIX-037 ANN-047 ANN-039 shows the menu of the %s as a sheet', async (tool, menu) => {
    expect((await sheetOf(tool)).querySelector(`.cm-sheet ${menu}`)).not.toBeNull();
  });

  it('UIX-033 UIX-056 ANN-053 the annotation tools are a sheet, with undo and redo', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v0' }] });
    const ui = TestBed.inject(UiStore);
    ui.setMode('annotation'); // the app opens in organization mode
    ui.setViewport(800, 380); // compact
    ui.hasDocument.set(true);
    ui.openPopup(POPUP_TOOLS);
    const fixture = TestBed.createComponent(PopupHost);
    await fixture.whenStable();
    const sheet = overlayRoot().querySelector('.cm-sheet')!;
    expect(sheet.querySelectorAll('app-tool-button')).toHaveLength(TOOL_ENTRIES.length);
    expect(sheet.querySelector('app-history-buttons')).not.toBeNull();
  });

  it('UIX-051 a pick in the sheet of the annotation tools chooses the tool and closes the sheet', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v0' }] });
    const ui = TestBed.inject(UiStore);
    ui.setMode('annotation'); // the app opens in organization mode
    ui.setViewport(800, 380); // compact
    ui.hasDocument.set(true);
    ui.openPopup(POPUP_TOOLS);
    const fixture = TestBed.createComponent(PopupHost);
    await fixture.whenStable();
    overlayRoot().querySelector<HTMLButtonElement>('.cm-sheet app-tool-button button')!.click();
    await fixture.whenStable();
    expect(ui.tool()).toBe(TOOL_ENTRIES[0]!.tool);
    expect(ui.popup()).toBeNull();
  });

  it.each(['eraser', 'mover'] as const)('ANN-052 the %s has no menu', async (tool) => {
    expect((await sheetOf(tool)).querySelector('.cm-sheet')).toBeNull();
  });
});
