import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { UiStore } from '../../state/ui.store';
import type { Tool } from '../../state/ui.store';
import { PopupHost } from './popup-host';
import { POPUP_TOOL_SETTINGS } from './tool-button';

async function sheetOf(tool: Tool): Promise<HTMLElement> {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v0' }] });
  const ui = TestBed.inject(UiStore);
  ui.setViewport(800, 380); // compact
  ui.hasDocument.set(true);
  ui.setTool(tool);
  ui.openPopup(POPUP_TOOL_SETTINGS);
  const fixture = TestBed.createComponent(PopupHost);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('PopupHost, the menus of the tools in the compact layout', () => {
  it.each([
    ['pen', 'app-tool-popup'],
    ['highlighter', 'app-tool-popup'],
    ['text', 'app-text-popup'],
    ['stamp', 'app-stamp-popup'],
  ] as const)('UIX-037 ANN-047 ANN-039 shows the menu of the %s as a sheet', async (tool, menu) => {
    expect((await sheetOf(tool)).querySelector(`.popup.sheet ${menu}`)).not.toBeNull();
  });

  it.each(['eraser', 'mover'] as const)('ANN-052 the %s has no menu', async (tool) => {
    expect((await sheetOf(tool)).querySelector('.popup')).toBeNull();
  });
});
