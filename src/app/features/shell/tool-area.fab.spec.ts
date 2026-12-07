import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { POPUP_ORG, UiStore } from '../../state/ui.store';
import { ToolArea } from './tool-area';

describe('ToolArea, the floating button of the compact layout', () => {
  async function setup() {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
    const ui = TestBed.inject(UiStore);
    ui.setMode('annotation'); // the app opens in organization mode
    ui.hasDocument.set(true);
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx + 100);
    const fixture = TestBed.createComponent(ToolArea);
    await fixture.whenStable();
    const press = async (): Promise<void> => {
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.fab')!.click();
      await fixture.whenStable();
    };
    const fab = (): HTMLButtonElement => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.fab')!;
    return { ui, press, fab, stable: () => fixture.whenStable() };
  }

  it('UIX-051 annotation: with a tool active a tap switches it off, and only the next one opens the tools', async () => {
    const { ui, press } = await setup();
    ui.setTool('pen');
    await press();
    expect([ui.tool(), ui.popup()]).toEqual([null, null]);
    await press();
    expect(ui.popup()?.id).toBe('tools');
    ui.setTool('pen'); // picked in the open popup, which the button then closes without losing the tool
    await press();
    expect([ui.tool(), ui.popup()]).toEqual(['pen', null]);
  });

  it('UIX-053 an active annotation tool presses the button, filled with its color where it has one', async () => {
    const { ui, fab, stable } = await setup();
    const look = (): unknown[] => [fab().getAttribute('aria-pressed'), fab().style.getPropertyValue('--cm-toggled-bg')];
    expect(look()).toEqual(['false', '']);
    ui.setTool('pen');
    await stable();
    expect(look()).toEqual(['true', TestBed.inject(ToolSettingsStore).colorOf('pen')]);
    expect(fab().style.getPropertyValue('--cm-toggled-fg')).not.toBe('');
    ui.setTool('eraser');
    await stable();
    expect(look()).toEqual(['true', '']);
  });

  it('UIX-051 organization: the same with an organization tool and its sheet', async () => {
    const { ui, press, stable } = await setup();
    ui.setMode('organization');
    ui.setOrgTool('bookmark');
    await stable();
    await press();
    expect([ui.orgTool(), ui.popup()]).toEqual([null, null]);
    await press();
    expect(ui.popup()?.id).toBe(POPUP_ORG);
  });
});
