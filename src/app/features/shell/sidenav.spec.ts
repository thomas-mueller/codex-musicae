import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { EditionStore } from '../../state/edition.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { AppShell } from './app-shell';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

const SIZES = {
  compact: { width: TUNABLES.layout.compactMaxWidthPx - 1, height: TUNABLES.layout.compactMaxHeightPx + 100 },
  medium: { width: TUNABLES.layout.compactMaxWidthPx + 100, height: TUNABLES.layout.compactMaxHeightPx + 100 },
  wide: { width: TUNABLES.layout.sidenavWideMinWidthPx, height: TUNABLES.layout.compactMaxHeightPx + 100 },
} as const;

describe('the sidenav in the shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] });
  });

  async function render(size: keyof typeof SIZES) {
    const ui = TestBed.inject(UiStore);
    const fixture = TestBed.createComponent(AppShell);
    await TestBed.inject(SessionStore).openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await settle();
    await fixture.whenStable();
    // after the first render: its size observer reports the test DOM's 0x0
    ui.setViewport(SIZES[size].width, SIZES[size].height);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const areas = () => Array.from(el.querySelectorAll<HTMLElement>('[data-side-area]'));
    return { ui, fixture, el, areas, sidenav: () => el.querySelector('mat-sidenav') };
  }

  for (const [size, open, over] of [['compact', false, true], ['medium', false, false], ['wide', true, false]] as const) {
    it(`UIX-068 ${size}: ${open ? 'open' : 'closed'} at start, ${over ? 'over' : 'beside'} the app`, async () => {
      const { sidenav } = await render(size);
      expect(sidenav()!.classList.contains('mat-drawer-opened')).toBe(open);
      expect(sidenav()!.classList.contains(over ? 'mat-drawer-over' : 'mat-drawer-side')).toBe(true);
    });
  }

  it('UIX-068 holds the areas Document (open), Settings, Help and Info; their content is made when first opened', async () => {
    const { el, fixture, areas } = await render('wide');
    expect(areas().map((area) => area.getAttribute('data-side-area'))).toEqual(['document', 'settings', 'help', 'info']);
    expect(areas().map((area) => area.classList.contains('mat-expanded'))).toEqual([true, false, false, false]);
    expect(el.querySelector('app-settings-view, app-help-view, app-info-view')).toBeNull();
    for (const area of areas().slice(1)) {
      area.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
    }
    await fixture.whenStable();
    expect(el.querySelector('[data-side-area="settings"] app-settings-view')).not.toBeNull();
    expect(el.querySelector('[data-side-area="help"] app-help-view')).not.toBeNull();
    expect(el.querySelector('[data-side-area="info"] app-info-view')).not.toBeNull();
  });

  it('UIX-068 the title row shows the app icon and name, with the edition and the version', async () => {
    const { el } = await render('wide');
    const title = el.querySelector('[data-testid="sidenav-title"]')!;
    expect(title.textContent).toContain(TUNABLES.identity.appName);
    expect(title.querySelector('img')!.getAttribute('src')).toBe(TUNABLES.identity.iconFile);
    expect(TUNABLES.identity.iconFile).not.toBe('favicon.ico'); // empty in the Android app: Capacitor answers that name itself
    expect(title.querySelector('sup')!.textContent).toBe(translate(`help.info.editionShort.${TestBed.inject(EditionStore).edition}`));
    expect(title.querySelector('sub')!.textContent).toBe('v-test');
  });

  it('UIX-068 full screen mode has no sidenav and keeps the canvas; leaving it brings the sidenav back', async () => {
    const { ui, fixture, el, sidenav } = await render('wide');
    const canvas = el.querySelector('app-canvas-area');
    ui.setMode('presentation');
    await fixture.whenStable();
    expect(sidenav()).toBeNull();
    expect(el.querySelector('app-canvas-area')).toBe(canvas);
    ui.setMode('organization');
    await fixture.whenStable();
    expect(sidenav()!.classList.contains('mat-drawer-opened')).toBe(true);
  });

  for (const [way, size, close] of [
    ['a tap on the backdrop', 'compact', (el: HTMLElement) => el.querySelector<HTMLElement>('.mat-drawer-backdrop')!.click()],
    ['Escape inside it', 'wide', (el: HTMLElement) => el.querySelector('mat-sidenav')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }))],
  ] as const) {
    it(`UIX-068 NAV-036 ${way} closes it as the library does, and the state follows`, async () => {
      const { ui, fixture, el } = await render(size);
      if (!ui.sidenavOpen()) {
        ui.toggleSidenav();
        await fixture.whenStable();
      }
      close(el);
      await vi.waitFor(() => expect(ui.sidenavOpen()).toBe(false));
    });
  }
});
