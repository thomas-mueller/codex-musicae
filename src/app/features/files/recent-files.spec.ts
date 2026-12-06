import { TestBed } from '@angular/core/testing';

import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { PreferencesStore } from '../../state/preferences.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { FileBar } from './file-bar';
import { POPUP_RECENT } from './open-file.directive';

describe('the recent files at the open-file button', () => {
  async function open(outcome: 'opened' | 'failed') {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
    await TestBed.inject(PreferencesStore).addRecent({ id: 'a', name: 'sonata.pdf' });
    const reopen = vi.spyOn(TestBed.inject(SessionStore), 'reopenRecent').mockResolvedValue(outcome);
    const fixture = TestBed.createComponent(FileBar);
    const ui = TestBed.inject(UiStore);
    ui.openPopup(POPUP_RECENT);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const menu = () => overlayRoot().querySelector<HTMLElement>('[data-testid="recent-menu"]');
    return { fixture, root, menu, ui, reopen };
  }

  it('UIX-040 FIL-026 stand in a menu at the button, which closes after a file is reopened', async () => {
    const { fixture, root, menu, ui, reopen } = await open('opened');
    const anchor = root.querySelector('[appopenfile]')!.parentElement!.querySelector('.cm-menu-anchor')!;
    expect(anchor.getAttribute('aria-expanded')).toBe('true');
    expect(menu()!.hasAttribute('data-popup')).toBe(true);
    expect(menu()!.textContent).toContain('sonata.pdf');
    menu()!.querySelector<HTMLButtonElement>('[data-testid="recent-file"]')!.click();
    await fixture.whenStable();
    expect(reopen).toHaveBeenCalledWith({ id: 'a', name: 'sonata.pdf' });
    expect(ui.popup()).toBeNull();
    expect(anchor.getAttribute('aria-expanded')).toBe('false');
  });

  it('FIL-026 stays open where the file could not be reopened', async () => {
    const { fixture, menu } = await open('failed');
    menu()!.querySelector<HTMLButtonElement>('[data-testid="recent-file"]')!.click();
    await fixture.whenStable();
    expect(menu()).not.toBeNull();
  });
});
