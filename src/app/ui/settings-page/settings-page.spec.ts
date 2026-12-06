import { TestBed } from '@angular/core/testing';

import { provideTestTransloco, translate } from '../../../testing/transloco';
import { SettingsPage } from './settings-page';
import type { SettingsSection } from './settings-page';

describe('SettingsPage', () => {
  it('UIX-026 UIX-060 a switch is named by its setting, and a tap on the name changes it', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco()] });
    const fixture = TestBed.createComponent(SettingsPage);
    const sections: SettingsSection[] = [
      { id: 'one', titleKey: 'a11y.settings', rows: [{ kind: 'switch', id: 'flag', labelKey: 'a11y.undo', checked: false, disabled: false }] },
    ];
    fixture.componentRef.setInput('titleKey', 'a11y.settings');
    fixture.componentRef.setInput('action', { icon: 'resetSettings', labelKey: 'a11y.undo' });
    fixture.componentRef.setInput('sections', sections);
    const switched: unknown[] = [];
    fixture.componentInstance.switched.subscribe((change) => switched.push(change));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const control = root.querySelector('button[role="switch"]')!;
    const name = root.querySelector('#' + control.getAttribute('aria-labelledby'))!;
    expect(name.textContent!.trim()).toBe(translate('a11y.undo'));
    (name as HTMLElement).click();
    expect(switched).toEqual([{ id: 'flag', checked: true }]);
  });
});
