import { TestBed } from '@angular/core/testing';

import { provideTestTransloco, translate } from '../../../testing/transloco';
import { SettingsPage } from './settings-page';
import type { SettingsSection } from './settings-page';

describe('SettingsPage', () => {
  it('UIX-026 UIX-074 a switch is named by its setting, and a tap on the name changes it', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco()] });
    const fixture = TestBed.createComponent(SettingsPage);
    const sections: SettingsSection[] = [
      { id: 'one', titleKey: 'a11y.settings', rows: [{ kind: 'switch', id: 'flag', labelKey: 'a11y.undo', checked: false, disabled: false }] },
    ];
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

  it('UIX-074 a shared title stands once above its rows, and a choice is named by the label of its field', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco()] });
    const fixture = TestBed.createComponent(SettingsPage);
    const heading = { labelKey: 'a11y.redo', hintKey: 'a11y.help' };
    const sections: SettingsSection[] = [
      {
        id: 'one',
        titleKey: 'a11y.settings',
        rows: [
          { kind: 'switch', id: 'first', labelKey: 'a11y.undo', checked: false, disabled: false, heading },
          { kind: 'switch', id: 'second', labelKey: 'a11y.undo', checked: false, disabled: false, heading, hintKey: 'a11y.document' },
          { kind: 'choice', id: 'pick', labelKey: 'a11y.undo', value: 'a', options: [{ value: 'a', labelKey: 'a11y.redo' }], disabled: false },
        ],
      },
    ];
    fixture.componentRef.setInput('action', { icon: 'resetSettings', labelKey: 'a11y.undo' });
    fixture.componentRef.setInput('sections', sections);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.heading')).toHaveLength(1);
    expect(root.querySelector('.heading')!.textContent).toContain(translate('a11y.redo'));
    const described = root.querySelector('[data-setting="second"] button[role="switch"]')!.getAttribute('aria-describedby')!;
    expect(root.querySelector('#' + described)!.textContent!.trim()).toBe(translate('a11y.document'));
    expect(root.querySelector('[data-setting="pick"] mat-label')!.textContent!.trim()).toBe(translate('a11y.undo'));
  });
});
