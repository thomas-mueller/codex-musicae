import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { UiStore } from '../../state/ui.store';
import { POPUP_ORG, ToolArea } from './tool-area';

describe('ToolArea, the floating button of the compact layout', () => {
  async function setup() {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx + 100);
    const fixture = TestBed.createComponent(ToolArea);
    await fixture.whenStable();
    const press = async (): Promise<void> => {
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.fab')!.click();
      await fixture.whenStable();
    };
    return { ui, press, stable: () => fixture.whenStable() };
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
