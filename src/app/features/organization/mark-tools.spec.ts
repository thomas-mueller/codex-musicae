import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { UiStore } from '../../state/ui.store';
import { MarkTools } from './mark-tools';

describe('Mark tool buttons', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] }));

  async function mount() {
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setMode('organization');
    const fixture = TestBed.createComponent(MarkTools);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const press = async (tool: string) => {
      root.querySelector<HTMLElement>(`[data-testid="tool-${tool}"] button`)!.click();
      await fixture.whenStable();
    };
    return { ui, root, press };
  }

  it('ORG-043 ORG-044 none is active at first; a press activates, a second one deactivates, one at a time', async () => {
    const { ui, press } = await mount();
    expect(ui.orgTool()).toBeNull();
    await press('bookmark');
    expect(ui.orgTool()).toBe('bookmark');
    await press('jump');
    expect(ui.orgTool()).toBe('jump');
    await press('jump');
    expect(ui.orgTool()).toBeNull();
  });
});
