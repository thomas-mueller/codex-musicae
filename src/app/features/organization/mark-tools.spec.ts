import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { TUNABLES } from '../../../config/tunables';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { MarkTools } from './mark-tools';

const TOOLS = ['bookmark', 'start', 'stop', 'jump', 'break'];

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

  it('ORG-042 offers the bookmark, start, stop, jump and slide break tools in this order', async () => {
    const { root } = await mount();
    expect(Array.from(root.querySelectorAll<HTMLElement>('mat-button-toggle'), (b) => b.dataset['testid'])).toEqual(TOOLS.map((t) => `tool-${t}`));
  });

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

  it('MRK-058 the active tool is filled with the color of the mark it adds next, the others are not', async () => {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const { ui, root, press } = await mount();
    const fill = (tool: string) => root.querySelector<HTMLElement>(`[data-testid="tool-${tool}"]`)!.style.getPropertyValue('--cm-toggled-bg');
    const { markStart, markStop, markBreak, jumpPalette, bookmarkPalette } = TUNABLES.colors;
    const colors = { bookmark: bookmarkPalette[0]!, start: markStart, stop: markStop, jump: jumpPalette[0]!, break: markBreak };
    for (const [tool, color] of Object.entries(colors)) {
      await press(tool);
      expect(ui.orgTool()).toBe(tool);
      expect(fill(tool), tool).toBe(color);
      expect(TOOLS.filter((other) => other !== tool).map(fill), tool).toEqual(['', '', '', '']);
      await press(tool);
      expect(fill(tool), tool).toBe('');
    }
  });
});
