import { TestBed } from '@angular/core/testing';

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
    const menu = () => root.querySelector<HTMLElement>('[data-testid="recent-menu"]');
    return { fixture, root, menu, ui, reopen };
  }

  it('UIX-040 FIL-026 stand in a menu at the button, which closes after a file is reopened', async () => {
    const { fixture, root, menu, ui, reopen } = await open('opened');
    expect(menu()!.parentElement).toBe(root.querySelector('[appopenfile]')!.parentElement);
    expect(menu()!.hasAttribute('data-popup')).toBe(true);
    expect(menu()!.textContent).toContain('sonata.pdf');
    menu()!.querySelector<HTMLButtonElement>('.row')!.click();
    await fixture.whenStable();
    expect(reopen).toHaveBeenCalledWith({ id: 'a', name: 'sonata.pdf' });
    expect(ui.popup()).toBeNull();
    expect(menu()).toBeNull();
  });

  it('FIL-008 stays open where the file could not be reopened', async () => {
    const { fixture, menu } = await open('failed');
    menu()!.querySelector<HTMLButtonElement>('.row')!.click();
    await fixture.whenStable();
    expect(menu()).not.toBeNull();
  });
});
