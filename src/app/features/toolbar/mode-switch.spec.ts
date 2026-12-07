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

  it('UIX-052 exactly the active mode is toggled', async () => {
    const { fixture, modeButtons, store } = await setup();
    expect(modeButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    store.setMode('organization');
    await fixture.whenStable();
    expect(modeButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
  });

  it('UIX-052 presentation is disabled without a document and enabled with one', async () => {
    const { fixture, modeButtons, store } = await setup();
    expect(modeButtons().map((b) => b.getAttribute('aria-disabled'))).toEqual([null, null, 'true']);
    store.hasDocument.set(true);
    await fixture.whenStable();
    expect(modeButtons()[2]?.getAttribute('aria-disabled')).toBeNull();
  });

  it('UIX-052 pressing a mode sets it', async () => {
    const { modeButtons, store } = await setup();
    modeButtons()[0]?.click();
    expect(store.mode()).toBe('organization');
  });

  it('UIX-062 the wide switch has the menu button after the modes; its menu holds settings and help only', async () => {
    const { fixture, buttons, store } = await setup();
    expect(buttons()).toHaveLength(4);
    expect(buttons()[3]!.getAttribute('aria-label')).toBe(translate('a11y.mainMenu'));
    buttons()[3]!.click();
    await fixture.whenStable();
    expect(store.popup()?.id).toBe('modes');
    expect(Array.from(overlayRoot().querySelectorAll<HTMLElement>('[data-testid="mode-menu"] [role="menuitem"]'), (item) => item.textContent!.trim())).toEqual(
      ['settings', 'help'].map((key) => translate(`a11y.${key}`)),
    );
    expect(overlayRoot().querySelector('[data-testid="mode-menu"] mat-divider')).toBeNull();
  });

  async function collapsed() {
    const all = await setup();
    all.fixture.componentRef.setInput('collapsed', true);
    await all.fixture.whenStable();
    return all;
  }

  const items = () => Array.from(overlayRoot().querySelectorAll<HTMLElement>('[data-testid="mode-menu"] [role="menuitem"]'));

  it('UIX-052 UIX-057 collapsed it is one menu button; its menu names the three modes, and below the divider settings and help', async () => {
    const { buttons, store, fixture } = await collapsed();
    const root: HTMLElement = fixture.nativeElement;
    expect(buttons()).toHaveLength(1);
    expect(root.querySelector('mat-icon')?.getAttribute('data-mat-icon-name')).toBe('mainMenu');
    buttons()[0]!.click();
    await fixture.whenStable();
    expect(store.popup()?.id).toBe('modes');
    expect(root.querySelector('.cm-menu-anchor')!.getAttribute('aria-expanded')).toBe('true');
    expect(items().map((item) => item.querySelector('span')!.textContent!.trim())).toEqual(
      ['modeOrganization', 'modeAnnotation', 'modePresentation', 'settings', 'help'].map((key) => translate(`a11y.${key}`)),
    );
    expect(items()[3]!.previousElementSibling!.tagName.toLowerCase()).toBe('mat-divider'); // UIX-057: the modes are set apart from the entries below
    expect(items().map((item) => item.getAttribute('aria-current'))).toEqual([null, 'true', null, null, null]);
    expect(items().map((item) => item.getAttribute('aria-disabled'))).toEqual(['false', 'false', 'true', 'false', 'false']);
    items()[0]!.click();
    await fixture.whenStable();
    expect(store.mode()).toBe('organization');
    expect(store.popup()).toBeNull();
  });

  it('UIX-025 UIX-052 the settings entry opens the settings and, used again, returns', async () => {
    const { buttons, store, fixture } = await collapsed();
    for (const mode of ['settings', 'annotation']) {
      buttons()[0]!.click();
      await fixture.whenStable();
      items()[3]!.click();
      await fixture.whenStable();
      expect(store.mode()).toBe(mode);
      expect(store.popup()).toBeNull();
    }
  });
});
