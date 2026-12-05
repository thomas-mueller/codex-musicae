import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { RefineTools } from './refine-tools';

describe('Refine and delete tool buttons', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] }));
  afterEach(() => vi.useRealTimers());

  async function mount() {
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setMode('organization');
    const fixture = TestBed.createComponent(RefineTools);
    fixture.componentRef.setInput('panel', true);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const button = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
    const press = async (id: string) => {
      button(id).querySelector('button')!.click();
      await fixture.whenStable();
    };
    return { ui, fixture, root, button, press };
  }

  it('ORG-039 no tool is active at first, pressing again deactivates, one tool at a time', async () => {
    const { ui, press } = await mount();
    expect(ui.orgTool()).toBeNull();
    await press('tool-refine');
    expect(ui.orgTool()).toBe('refine');
    await press('tool-delete');
    expect(ui.orgTool()).toBe('delete');
    await press('tool-delete');
    expect(ui.orgTool()).toBeNull();
  });

  it('ORG-035 a long press on refine opens its one choice', async () => {
    const { ui, fixture, button } = await mount();
    vi.useFakeTimers();
    button('tool-refine').dispatchEvent(new MouseEvent('pointerdown', { button: 0 }));
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    vi.useRealTimers();
    await fixture.whenStable();
    expect(ui.orgTool()).toBe('refine');
    const choice = overlayRoot().querySelector('[data-testid="refine-choice"]')!;
    choice.querySelector<HTMLButtonElement>('[data-testid="refine-hint"] button')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(ToolSettingsStore).refineHint()).toBe(true);
    expect(ui.popup()).toBeNull();
  });
});
