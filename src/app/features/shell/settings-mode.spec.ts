import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { AppShell } from './app-shell';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

const SIZES = {
  compact: { width: TUNABLES.layout.compactMaxWidthPx - 1, height: TUNABLES.layout.compactMaxHeightPx + 100 },
  expanded: { width: TUNABLES.layout.compactMaxWidthPx + 100, height: TUNABLES.layout.compactMaxHeightPx + 100 },
} as const;

describe('settings mode in the shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] });
  });

  async function render(sizeClass: keyof typeof SIZES) {
    const ui = TestBed.inject(UiStore);
    const fixture = TestBed.createComponent(AppShell);
    await TestBed.inject(SessionStore).openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    TestBed.inject(UiStore).setMode('annotation'); // FIL-048: a file without stored systems opens in organization mode
    await settle();
    await fixture.whenStable();
    // after the first render: its size observer reports the test DOM's 0x0
    ui.setViewport(SIZES[sizeClass].width, SIZES[sizeClass].height);
    await fixture.whenStable();
    expect(ui.sizeClass()).toBe(sizeClass);
    const el = fixture.nativeElement as HTMLElement;
    const find = (key: string, root = '') => el.querySelector<HTMLButtonElement>(`${root} button[aria-label="${translate(`a11y.${key}`)}"]`);
    const areas = () => Array.from(el.querySelectorAll<HTMLElement>('[data-area]')).filter((e) => !e.hidden).map((e) => e.getAttribute('data-area'));
    return { ui, fixture, el, find, areas, doc: TestBed.inject(SessionStore).activeDocument()! };
  }

  for (const sizeClass of ['compact', 'expanded'] as const) {

    it(`UIX-025 ${sizeClass}: the button opens the settings below the top bar only, and returns`, async () => {
      const { ui, fixture, el, find, areas } = await render(sizeClass);
      // compact (narrow) it is the last entry of the one menu button
      const toggle = async (): Promise<void> => {
        if (sizeClass === 'compact') {
          find('mainMenu')!.click();
          await fixture.whenStable();
          [...overlayRoot().querySelectorAll<HTMLElement>('[data-testid="mode-menu"] [role="menuitem"]')].at(-1)!.click();
        } else {
          find('settings')!.click();
        }
        await fixture.whenStable();
      };
      const pressed = () => find(sizeClass === 'compact' ? 'mainMenu' : 'settings')!.getAttribute('aria-pressed');
      await toggle();
      expect(ui.mode()).toBe('settings');
      expect(areas()).toEqual(['top', 'settings']);
      expect(el.querySelector('app-tool-area, app-canvas-area, app-bottom-bar')).toBeNull();
      expect(pressed()).toBe('true');
      await toggle();
      expect(ui.mode()).toBe('annotation');
      expect(areas()).toEqual(['top', 'canvas', 'bottom']);
      expect(pressed()).toBe('false');
    });
  }
});
