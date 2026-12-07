import { TestBed } from '@angular/core/testing';

import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { UiStore } from '../../state/ui.store';
import { ModeSwitch } from './mode-switch';

describe('ModeSwitch', () => {
  async function setup() {
    TestBed.configureTestingModule({ providers: [provideTestTransloco()] });
    TestBed.inject(UiStore).setMode('annotation'); // the app opens in organization mode
    const fixture = TestBed.createComponent(ModeSwitch);
    await fixture.whenStable();
    const buttons = () => Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'));
    return { fixture, buttons, modeButtons: () => buttons().slice(0, 3), store: TestBed.inject(UiStore) };
  }

  it('UIX-077 exactly the active mode is toggled', async () => {
    const { fixture, modeButtons, store } = await setup();
    expect(modeButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    store.setMode('organization');
    await fixture.whenStable();
    expect(modeButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
  });

  it('UIX-077 presentation is disabled without a document and enabled with one', async () => {
    const { fixture, modeButtons, store } = await setup();
    expect(modeButtons().map((b) => b.getAttribute('aria-disabled'))).toEqual([null, null, 'true']);
    store.hasDocument.set(true);
    await fixture.whenStable();
    expect(modeButtons()[2]?.getAttribute('aria-disabled')).toBeNull();
  });

  it('UIX-077 pressing a mode sets it', async () => {
    const { modeButtons, store } = await setup();
    modeButtons()[0]?.click();
    expect(store.mode()).toBe('organization');
  });

  it('UIX-077 the wide switch has the button of the sidenav after the modes; it toggles it without a menu', async () => {
    const { fixture, buttons, store } = await setup();
    expect(buttons()).toHaveLength(4);
    expect(buttons()[3]!.getAttribute('aria-label')).toBe(translate('a11y.mainMenu'));
    for (const open of [true, false]) {
      buttons()[3]!.click();
      await fixture.whenStable();
      expect(store.sidenavOpen()).toBe(open);
      expect(buttons()[3]!.getAttribute('aria-expanded')).toBe(String(open));
      expect(store.popup()).toBeNull();
    }
  });

  async function collapsed() {
    const all = await setup();
    all.fixture.componentRef.setInput('collapsed', true);
    await all.fixture.whenStable();
    return all;
  }

  const items = () => Array.from(overlayRoot().querySelectorAll<HTMLElement>('[data-testid="mode-menu"] [role="menuitem"]'));

  it('UIX-077 collapsed it is one menu button; its menu names the three modes, and below the divider the sidenav', async () => {
    const { buttons, store, fixture } = await collapsed();
    const root: HTMLElement = fixture.nativeElement;
    expect(buttons()).toHaveLength(1);
    expect(root.querySelector('mat-icon')?.getAttribute('data-mat-icon-name')).toBe('mainMenu');
    buttons()[0]!.click();
    await fixture.whenStable();
    expect(store.popup()?.id).toBe('modes');
    expect(root.querySelector('.cm-menu-anchor')!.getAttribute('aria-expanded')).toBe('true');
    expect(items().map((item) => item.querySelector('span')!.textContent!.trim())).toEqual(
      ['modeOrganization', 'modeAnnotation', 'modePresentation', 'sidenav'].map((key) => translate(`a11y.${key}`)),
    );
    expect(items()[3]!.previousElementSibling!.tagName.toLowerCase()).toBe('mat-divider'); // the modes are set apart from the entry below
    expect(items().map((item) => item.getAttribute('aria-current'))).toEqual([null, 'true', null, null]);
    expect(items().map((item) => item.getAttribute('aria-disabled'))).toEqual(['false', 'false', 'true', 'false']);
    items()[0]!.click();
    await fixture.whenStable();
    expect(store.mode()).toBe('organization');
    expect(store.popup()).toBeNull();
  });

  it('UIX-077 the sidenav entry opens the sidenav', async () => {
    const { buttons, store, fixture } = await collapsed();
    buttons()[0]!.click();
    await fixture.whenStable();
    items()[3]!.click();
    await fixture.whenStable();
    expect(store.sidenavOpen()).toBe(true);
    expect(store.popup()).toBeNull();
    expect(store.mode()).toBe('annotation');
  });
});
